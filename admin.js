/* global araliVdb, wp */
(() => {
  'use strict';

  const get = (id) => document.getElementById('arali-' + id);
  const form = get('vdb-form');
  const fields = ['name', 'sku', 'size', 'colour', 'price', 'stock'];
  const messages = araliVdb.messages;
  const preview = get('preview');
  const status = get('status');
  const save = get('save');
  const download = get('download');
  let product = null;
  let parentImage = null;

  function node(tag, text) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function invalidate(message) {
    product = null;
    preview.replaceChildren();
    save.disabled = true;
    download.disabled = true;
    status.textContent = message;
  }

  function imagePicker(container, getImage, setImage) {
    const choose = node('button', messages.choose);
    const remove = node('button', messages.remove);
    const imageStatus = node('span');
    choose.type = remove.type = 'button';
    choose.className = remove.className = 'button button-small';
    container.classList.add('arali-vdb-image');
    container.append(choose, remove, imageStatus);

    function update() {
      const image = getImage();
      imageStatus.textContent = image ? messages.selected : messages.none;
      remove.hidden = !image;
    }

    choose.addEventListener('click', () => {
      const picker = wp.media({ title: messages.media, library: { type: 'image' }, multiple: false });
      picker.on('select', () => {
        const selected = picker.state().get('selection').first().toJSON();
        setImage({ id: Number(selected.id), url: selected.url });
        update();
      });
      picker.open();
    });
    remove.addEventListener('click', () => {
      setImage(null);
      update();
    });
    update();
    return update;
  }

  const updateParentImage = imagePicker(
    get('parent-image'),
    () => parentImage,
    (image) => {
      parentImage = image;
      if (product) product.image = image;
    }
  );

  const values = (field) => get(field).value.split(',').map((value) => value.trim()).filter(Boolean);
  const safeCSV = (value) => !/^[\s\u0000-\u001f]*[=+@\-]/u.test(value);

  function validValues(items) {
    return !items.length || (
      items.length > 1 &&
      new Set(items.map((value) => value.toLowerCase())).size === items.length &&
      items.every((value) => value.length <= 80 && safeCSV(value))
    );
  }

  function validSKUs() {
    const skus = [product.sku, ...product.rows.map((row) => row.sku)].map((sku) => sku.toLowerCase());
    if (new Set(skus).size !== skus.length) {
      status.textContent = messages.duplicate;
      return false;
    }
    return true;
  }

  function editableCell(row, key, index) {
    const cell = node('td');
    const input = node('input');
    input.value = row[key];
    input.required = true;
    input.setAttribute('aria-label', messages[key] + ' ' + (index + 1));
    if (key === 'sku') {
      input.maxLength = 80;
      input.pattern = '[A-Za-z0-9][A-Za-z0-9_\\-]*';
    } else {
      input.type = 'number';
      input.min = '0';
      input.max = key === 'price' ? '99999999' : '999999';
      input.step = key === 'price' ? '0.01' : '1';
    }
    input.addEventListener('input', () => { row[key] = input.value; });
    cell.append(input);
    return cell;
  }

  function render() {
    const table = node('table');
    table.className = 'widefat striped';
    const header = table.createTHead().insertRow();
    const keys = Object.keys(product.attributes);
    [...keys.map((key) => messages[key]), messages.sku, messages.price, messages.stock, messages.image].forEach((label) => {
      const heading = node('th', label);
      heading.scope = 'col';
      header.append(heading);
    });
    const body = table.createTBody();
    product.rows.forEach((row, index) => {
      const tr = body.insertRow();
      keys.forEach((key) => tr.append(node('td', row[key])));
      ['sku', 'price', 'stock'].forEach((key) => tr.append(editableCell(row, key, index)));
      const image = tr.insertCell();
      imagePicker(image, () => row.image, (selected) => { row.image = selected; });
    });
    preview.replaceChildren(table);
    save.disabled = false;
    download.disabled = false;
    status.textContent = messages.preview;
  }

  function generate() {
    invalidate('');
    if (!form.reportValidity()) return;
    const size = values('size');
    const colour = values('colour');
    const name = get('name').value.trim();
    if ((!size.length && !colour.length) || !validValues(size) || !validValues(colour) || !name || !safeCSV(name)) {
      invalidate(messages.attributes);
      return;
    }
    if ((size.length || 1) * (colour.length || 1) > araliVdb.max) {
      invalidate(messages.limit);
      return;
    }
    const rows = [];
    const sku = get('sku').value;
    for (const sizeValue of size.length ? size : ['']) {
      for (const colourValue of colour.length ? colour : ['']) {
        rows.push({
          size: sizeValue, colour: colourValue, sku: sku + '-' + (rows.length + 1),
          price: Number(get('price').value).toFixed(2), stock: String(Number(get('stock').value)), image: null,
        });
      }
    }
    const attributes = {};
    if (size.length) attributes.size = size;
    if (colour.length) attributes.colour = colour;
    product = { name, sku, attributes, image: parentImage, rows };
    render();
  }

  function csv() {
    const entries = Object.entries(product.attributes);
    const header = ['Type', 'SKU', 'Name', 'Published', 'Parent', 'Regular price', 'Stock', 'Images'];
    entries.forEach((_, index) => {
      const number = index + 1;
      header.push('Attribute ' + number + ' name', 'Attribute ' + number + ' value(s)', 'Attribute ' + number + ' visible', 'Attribute ' + number + ' global');
    });
    const attributeCells = (row) => entries.flatMap(([key, options]) => [
      key === 'size' ? 'Size' : 'Colour', row ? row[key] : options.join(', '), '1', '0',
    ]);
    const rows = [
      header,
      ['variable', product.sku, product.name, '-1', '', '', '', product.image?.url || '', ...attributeCells()],
      ...product.rows.map((row) => ['variation', row.sku, product.name, '1', product.sku, row.price, row.stock, row.image?.url || '', ...attributeCells(row)]),
    ];
    return rows.map((row) => row.map((value) => '"' + String(value).replace(/"/g, '""') + '"').join(',')).join('\r\n') + '\r\n';
  }

  fields.forEach((field) => get(field).addEventListener('input', () => {
    if (product) invalidate(messages.stale);
  }));
  get('demo').addEventListener('click', () => {
    const sample = ['Classic T-Shirt', 'DEMO-TEE', 'S, M, L', 'Black, White', '19.99', '10'];
    fields.forEach((field, index) => { get(field).value = sample[index]; });
    parentImage = null;
    updateParentImage();
    generate();
  });
  get('generate').addEventListener('click', generate);
  download.addEventListener('click', () => {
    if (!product || !form.reportValidity() || !validSKUs()) return;
    const url = URL.createObjectURL(new Blob([csv()], { type: 'text/csv;charset=utf-8' }));
    const link = node('a');
    link.href = url;
    link.download = product.sku + '-variations.csv';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  form.addEventListener('submit', (event) => {
    if (!product || !validSKUs()) {
      event.preventDefault();
      return;
    }
    get('vdb-payload').value = JSON.stringify({
      name: product.name,
      sku: product.sku,
      image: product.image?.id || 0,
      rows: product.rows.map((row) => ({ ...row, image: row.image?.id || 0 })),
    });
    save.disabled = true;
  });
})();
