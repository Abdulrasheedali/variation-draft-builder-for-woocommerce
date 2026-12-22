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
  const publish = get('publish');
  const publishField = get('vdb-publish');
  let product = null;
  let parentImage = null;

  function node(tag, text) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function setReady(ready) {
    save.disabled = download.disabled = !ready;
    if (publish) publish.disabled = !ready;
  }

  function invalidate(message) {
    product = null;
    preview.replaceChildren();
    setReady(false);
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

  function bulkBar() {
    const bar = node('p');
    bar.className = 'arali-vdb-bulk';
    bar.append(node('strong', messages.bulk));
    let size = null;
    if (product.attributes.size) {
      size = node('select');
      size.setAttribute('aria-label', messages.size);
      [['', messages.allSizes], ...product.attributes.size.map((value) => [value, value])].forEach(([value, label]) => {
        const option = node('option', label);
        option.value = value;
        size.append(option);
      });
      bar.append(size);
    }
    const inputs = ['price', 'stock'].map((key) => {
      const input = node('input');
      input.type = 'number';
      input.min = '0';
      input.max = key === 'price' ? '99999999' : '999999';
      input.step = key === 'price' ? '0.01' : '1';
      input.placeholder = messages[key];
      input.setAttribute('aria-label', messages.bulk + ' ' + messages[key]);
      bar.append(input);
      return [key, input];
    });
    const apply = node('button', messages.apply);
    apply.type = 'button';
    apply.className = 'button';
    apply.addEventListener('click', () => {
      if (!inputs.every(([, input]) => input.reportValidity())) return;
      product.rows.forEach((row) => {
        if (size && size.value && row.size !== size.value) return;
        inputs.forEach(([key, input]) => {
          if (input.value === '') return;
          row[key] = key === 'price' ? Number(input.value).toFixed(2) : String(Number(input.value));
        });
      });
      render();
      status.textContent = messages.applied;
    });
    bar.append(apply);
    // Enter inside the bulk fields must not submit the product form.
    bar.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        apply.click();
      }
    });
    return bar;
  }

  // SKU such as TEE-M-BLACK; falls back to the row number for non-Latin values.
  function makeSKU(base, parts, number, used) {
    const words = parts.filter(Boolean).map((part) => part.toUpperCase().replace(/[^A-Z0-9]+/g, ''));
    const suffix = words.length && words.every(Boolean) ? words.join('-') : String(number);
    const stem = (base + '-' + suffix).slice(0, 76);
    let sku = stem;
    for (let extra = 2; used.has(sku.toLowerCase()); extra += 1) sku = stem + '-' + extra;
    used.add(sku.toLowerCase());
    return sku;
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
    preview.replaceChildren(bulkBar(), table);
    setReady(true);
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
    const used = new Set([sku.toLowerCase()]);
    for (const sizeValue of size.length ? size : ['']) {
      for (const colourValue of colour.length ? colour : ['']) {
        rows.push({
          size: sizeValue, colour: colourValue, sku: makeSKU(sku, [sizeValue, colourValue], rows.length + 1, used),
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
    const publishing = Boolean(publish) && event.submitter === publish;
    if (publishing && !window.confirm(messages.confirm)) {
      event.preventDefault();
      return;
    }
    publishField.value = publishing ? '1' : '';
    get('vdb-payload').value = JSON.stringify({
      name: product.name,
      sku: product.sku,
      image: product.image?.id || 0,
      rows: product.rows.map((row) => ({ ...row, image: row.image?.id || 0 })),
    });
    save.disabled = true;
    if (publish) publish.disabled = true;
  });
})();
