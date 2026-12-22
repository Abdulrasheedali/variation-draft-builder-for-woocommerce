<?php
/**
 * Plugin Name: Variation Draft Builder for WooCommerce
 * Description: Preview product variations, export a WooCommerce CSV, or create a variable product as a draft or published.
 * Version: 1.1.1
 * Requires at least: 6.5
 * Requires PHP: 7.4
 * Requires Plugins: woocommerce
 * Author: Abdul Rasheed Ali
 * Author URI: https://woocommerce-variation-csv-generator.vercel.app/
 * License: GPL-2.0-or-later
 * License URI: https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain: variation-draft-builder-for-woocommerce
 */

defined( 'ABSPATH' ) || exit;

final class Arali_Variation_Draft_Builder {
	const SLUG = 'variation-draft-builder-for-woocommerce';
	const CAPABILITY = 'edit_products';
	const MAX_ROWS = 100;

	public static function boot() {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
		add_action( 'admin_post_arali_vdb_create', array( __CLASS__, 'create' ) );
	}

	public static function menu() {
		if ( ! class_exists( 'WooCommerce' ) ) {
			return;
		}
		$hook = add_submenu_page(
			'woocommerce',
			__( 'Variation Draft Builder', 'variation-draft-builder-for-woocommerce' ),
			__( 'Variation Draft Builder', 'variation-draft-builder-for-woocommerce' ),
			self::CAPABILITY,
			self::SLUG,
			array( __CLASS__, 'page' )
		);
		if ( $hook ) {
			add_action( 'load-' . $hook, array( __CLASS__, 'assets' ) );
		}
	}

	public static function assets() {
		wp_enqueue_media();
		wp_enqueue_style( self::SLUG, plugins_url( 'admin.css', __FILE__ ), array(), '1.1.1' );
		wp_enqueue_script( self::SLUG, plugins_url( 'admin.js', __FILE__ ), array(), '1.1.1', true );
		wp_localize_script( self::SLUG, 'araliVdb', array(
			'max' => self::MAX_ROWS,
			'messages' => array(
				'attributes' => __( 'Enter two or more unique values for each attribute you use. Use at least one attribute.', 'variation-draft-builder-for-woocommerce' ),
				'duplicate' => __( 'Each SKU must be unique, including the parent SKU.', 'variation-draft-builder-for-woocommerce' ),
				'limit' => __( 'This tool supports up to 100 variations per product.', 'variation-draft-builder-for-woocommerce' ),
				'preview' => __( 'Preview ready. You can edit each row below.', 'variation-draft-builder-for-woocommerce' ),
				'stale' => __( 'Generate a fresh preview after changing the product fields.', 'variation-draft-builder-for-woocommerce' ),
				'media' => __( 'Select product image', 'variation-draft-builder-for-woocommerce' ),
				'image' => __( 'Image', 'variation-draft-builder-for-woocommerce' ),
				'choose' => __( 'Choose image', 'variation-draft-builder-for-woocommerce' ),
				'remove' => __( 'Remove', 'variation-draft-builder-for-woocommerce' ),
				'selected' => __( 'Image selected', 'variation-draft-builder-for-woocommerce' ),
				'none' => __( 'No image selected', 'variation-draft-builder-for-woocommerce' ),
				'size' => __( 'Size', 'variation-draft-builder-for-woocommerce' ),
				'colour' => __( 'Colour', 'variation-draft-builder-for-woocommerce' ),
				'sku' => __( 'SKU', 'variation-draft-builder-for-woocommerce' ),
				'price' => __( 'Price', 'variation-draft-builder-for-woocommerce' ),
				'stock' => __( 'Stock', 'variation-draft-builder-for-woocommerce' ),
				'bulk' => __( 'Set all rows:', 'variation-draft-builder-for-woocommerce' ),
				'allSizes' => __( 'All sizes', 'variation-draft-builder-for-woocommerce' ),
				'apply' => __( 'Apply', 'variation-draft-builder-for-woocommerce' ),
				'applied' => __( 'Rows updated.', 'variation-draft-builder-for-woocommerce' ),
				'confirm' => __( 'Publish this product now? It will be visible in your store.', 'variation-draft-builder-for-woocommerce' ),
			),
		) );
	}

	public static function page() {
		if ( ! current_user_can( self::CAPABILITY ) ) {
			return;
		}
		?>
		<div class="wrap arali-vdb">
			<h1><?php esc_html_e( 'Variation Draft Builder', 'variation-draft-builder-for-woocommerce' ); ?></h1>
			<p><?php esc_html_e( 'Generate size and colour combinations, review each variation, then export CSV or create a draft product.', 'variation-draft-builder-for-woocommerce' ); ?></p>
			<form id="arali-vdb-form" method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<input type="hidden" name="action" value="arali_vdb_create">
				<input type="hidden" name="arali_publish" id="arali-vdb-publish" value="">
				<input type="hidden" name="arali_payload" id="arali-vdb-payload">
				<input type="hidden" name="arali_request" value="<?php echo esc_attr( wp_generate_uuid4() ); ?>">
				<?php wp_nonce_field( 'arali_vdb_create' ); ?>
				<div class="arali-vdb-fields">
					<label><?php esc_html_e( 'Product name', 'variation-draft-builder-for-woocommerce' ); ?><input id="arali-name" required maxlength="120"></label>
					<label><?php esc_html_e( 'Parent SKU', 'variation-draft-builder-for-woocommerce' ); ?><input id="arali-sku" required maxlength="60" pattern="[A-Za-z0-9][A-Za-z0-9_\-]*"></label>
					<label><?php esc_html_e( 'Sizes (comma separated)', 'variation-draft-builder-for-woocommerce' ); ?><input id="arali-size" maxlength="500" placeholder="S, M, L"></label>
					<label><?php esc_html_e( 'Colours (comma separated)', 'variation-draft-builder-for-woocommerce' ); ?><input id="arali-colour" maxlength="500" placeholder="Black, White"></label>
					<label><?php esc_html_e( 'Default price', 'variation-draft-builder-for-woocommerce' ); ?><input id="arali-price" type="number" required min="0" max="99999999" step="0.01" value="19.99"></label>
					<label><?php esc_html_e( 'Default stock', 'variation-draft-builder-for-woocommerce' ); ?><input id="arali-stock" type="number" required min="0" max="999999" step="1" value="10"></label>
					<div id="arali-parent-image"></div>
				</div>
				<p>
					<button type="button" id="arali-demo" class="button"><?php esc_html_e( 'Load Demo', 'variation-draft-builder-for-woocommerce' ); ?></button>
					<button type="button" id="arali-generate" class="button"><?php esc_html_e( 'Generate Preview', 'variation-draft-builder-for-woocommerce' ); ?></button>
				</p>
				<p id="arali-status" role="status" aria-live="polite"></p>
				<div class="arali-vdb-table" id="arali-preview"></div>
				<p>
					<button type="button" class="button" id="arali-download" disabled><?php esc_html_e( 'Download CSV', 'variation-draft-builder-for-woocommerce' ); ?></button>
					<button type="submit" class="button button-primary" id="arali-save" disabled><?php esc_html_e( 'Create Draft Product', 'variation-draft-builder-for-woocommerce' ); ?></button>
					<?php if ( current_user_can( 'publish_products' ) ) : ?>
						<button type="submit" class="button" id="arali-publish" disabled><?php esc_html_e( 'Publish Product', 'variation-draft-builder-for-woocommerce' ); ?></button>
					<?php endif; ?>
				</p>
			</form>
		</div>
		<?php
	}

	private static function fail( $message ) {
		wp_die( esc_html( $message ), '', array( 'response' => 400, 'back_link' => true ) );
	}

	private static function invalid() {
		self::fail( __( 'The variation data is invalid. Go back and generate a fresh preview.', 'variation-draft-builder-for-woocommerce' ) );
	}

	private static function sku( $value ) {
		return is_string( $value ) && preg_match( '/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/D', $value );
	}

	private static function image_id( $value ) {
		if ( ! is_int( $value ) || $value < 0 || ( $value && ( ! wp_attachment_is_image( $value ) || ! current_user_can( 'read_post', $value ) ) ) ) {
			self::invalid();
		}
		return $value;
	}

	public static function create() {
		if ( ! current_user_can( self::CAPABILITY ) || ! class_exists( 'WC_Product_Variable' ) ) {
			wp_die( esc_html__( 'You cannot create products.', 'variation-draft-builder-for-woocommerce' ), '', array( 'response' => 403 ) );
		}
		check_admin_referer( 'arali_vdb_create' );

		$publish = isset( $_POST['arali_publish'] ) && '1' === $_POST['arali_publish'];
		if ( $publish && ! current_user_can( 'publish_products' ) ) {
			wp_die( esc_html__( 'You cannot publish products.', 'variation-draft-builder-for-woocommerce' ), '', array( 'response' => 403 ) );
		}

		// The JSON is unslashed before decoding and each accepted field is validated below.
		// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
		$raw = isset( $_POST['arali_payload'] ) && is_string( $_POST['arali_payload'] ) ? wp_unslash( $_POST['arali_payload'] ) : '';
		$request = isset( $_POST['arali_request'] ) && is_string( $_POST['arali_request'] ) ? sanitize_text_field( wp_unslash( $_POST['arali_request'] ) ) : '';
		$data = strlen( $raw ) <= 100000 ? json_decode( $raw, true, 12 ) : null;
		if ( ! wp_is_uuid( $request, 4 ) || ! is_array( $data ) || ! is_string( $data['name'] ?? null ) || strlen( $data['name'] ) > 480 || ! self::sku( $data['sku'] ?? null ) || ! is_array( $data['rows'] ?? null ) || ! count( $data['rows'] ) || count( $data['rows'] ) > self::MAX_ROWS ) {
			self::invalid();
		}
		$name = sanitize_text_field( $data['name'] );
		if ( '' === $name ) {
			self::invalid();
		}
		$key = 'arali_vdb_' . hash( 'sha256', get_current_user_id() . ':' . $request );
		$existing = (int) get_option( $key, 0 );
		if ( $existing && current_user_can( 'edit_post', $existing ) ) {
			wp_safe_redirect( admin_url( 'post.php?post=' . $existing . '&action=edit' ) );
			exit;
		}

		$parent_image = self::image_id( $data['image'] ?? null );
		$attributes = array();
		$combinations = array();
		$skus = array( strtolower( $data['sku'] ) => true );
		$prepared = array();
		foreach ( $data['rows'] as $row ) {
			if ( ! is_array( $row ) || ! self::sku( $row['sku'] ?? null ) || ! is_string( $row['price'] ?? null ) || ! preg_match( '/^\d{1,8}(?:\.\d{1,2})?$/D', $row['price'] ) || ! is_string( $row['stock'] ?? null ) || ! preg_match( '/^\d{1,6}$/D', $row['stock'] ) ) {
				self::invalid();
			}
			$sku_key = strtolower( $row['sku'] );
			if ( isset( $skus[ $sku_key ] ) ) {
				self::invalid();
			}
			$skus[ $sku_key ] = true;
			$values = array();
			foreach ( array( 'size', 'colour' ) as $attribute ) {
				$value = $row[ $attribute ] ?? null;
				if ( ! is_string( $value ) || strlen( $value ) > 320 || sanitize_text_field( $value ) !== $value || false !== strpos( $value, ',' ) ) {
					self::invalid();
				}
				if ( '' !== $value ) {
					$values[ $attribute ] = $value;
					$attributes[ $attribute ][] = $value;
				}
			}
			$combination = wp_json_encode( $values );
			if ( ! $values || isset( $combinations[ $combination ] ) ) {
				self::invalid();
			}
			$combinations[ $combination ] = true;
			$prepared[] = array( $row, $values, self::image_id( $row['image'] ?? null ) );
		}
		foreach ( $prepared as $entry ) {
			if ( count( $attributes ) !== count( $entry[1] ) ) {
				self::invalid();
			}
		}
		foreach ( array_keys( $skus ) as $sku ) {
			if ( wc_get_product_id_by_sku( $sku ) ) {
				self::fail( sprintf( /* translators: %s: product SKU. */ __( 'This store already uses SKU %s.', 'variation-draft-builder-for-woocommerce' ), $sku ) );
			}
		}
		if ( ! add_option( $key, 'pending', '', false ) ) {
			self::fail( __( 'This request has already been submitted. Check Products before retrying.', 'variation-draft-builder-for-woocommerce' ) );
		}

		$product = new WC_Product_Variable();
		$created = array();
		try {
			$product->set_name( $name );
			$product->set_sku( $data['sku'] );
			$product->set_status( 'draft' );
			$product->set_image_id( $parent_image );
			$objects = array();
			foreach ( $attributes as $attribute => $values ) {
				$object = new WC_Product_Attribute();
				$object->set_name( 'size' === $attribute ? 'Size' : 'Colour' );
				$object->set_options( array_values( array_unique( $values ) ) );
				$object->set_position( count( $objects ) );
				$object->set_visible( true );
				$object->set_variation( true );
				$objects[] = $object;
			}
			$product->set_attributes( $objects );
			$id = $product->save();
			if ( ! $id ) {
				throw new RuntimeException();
			}
			foreach ( $prepared as list( $row, $values, $image ) ) {
				$variation = new WC_Product_Variation();
				$variation->set_parent_id( $id );
				$variation->set_attributes( $values );
				$variation->set_sku( $row['sku'] );
				$variation->set_regular_price( $row['price'] );
				$variation->set_price( $row['price'] );
				$variation->set_manage_stock( true );
				$variation->set_stock_quantity( (int) $row['stock'] );
				$variation->set_stock_status( (int) $row['stock'] ? 'instock' : 'outofstock' );
				$variation->set_image_id( $image );
				if ( ! $variation->save() ) {
					throw new RuntimeException();
				}
				$created[] = $variation;
			}
			WC_Product_Variable::sync( $id );
			if ( $publish ) {
				// Publish only after every variation was saved.
				$product = wc_get_product( $id );
				$product->set_status( 'publish' );
				$product->save();
			}
			update_option( $key, $id, false );
		} catch ( Throwable $error ) {
			foreach ( $created as $variation ) {
				$variation->delete( true );
			}
			if ( $product->get_id() ) {
				$product->delete( true );
			}
			delete_option( $key );
			self::fail( __( 'WooCommerce could not create the product. Check that the SKUs are unique and try again.', 'variation-draft-builder-for-woocommerce' ) );
		}
		wp_safe_redirect( admin_url( 'post.php?post=' . $id . '&action=edit' ) );
		exit;
	}
}

Arali_Variation_Draft_Builder::boot();
