'use strict';

/* ==========================================================================
   North Star Bakery - script.js
   Loaded by index.html, products.html, about.html, and contact.html.

   Interactive feature: "My Pre-Order List"
   - Products page: each item gets an "Add to list" button. The list panel
     at the top of the page updates right away, with quantity buttons, a
     remove button, and an estimated total.
   - localStorage: the list is saved every time it changes and loaded again
     whenever any page opens, so the count in the navigation stays correct.
   - Contact page: the saved list fills in the "Item details" box, and the
     form is checked by JavaScript before anything can be sent.

   How this file is organized
     1. Data (arrays and objects)
     2. Small helpers
     3. Saving and loading (localStorage)
     4. Changing the list
     5. Showing the list on the page
     6. Contact form: pre-filling
     7. Contact form: validation
     8. Contact form: submitting
     9. Event wiring and start-up
   ========================================================================== */


/* ---------- 1. Data ---------- */

const STORAGE_KEY = 'northStarPreOrderList';
const MAX_QTY = 12;

/* ARRAY of OBJECTS: every item a visitor can add to the list. The "id" matches
   the data-product attribute in the HTML. Prices come from the Our Products
   page. An item with max: null and quoted: true is priced by request. */
const products = [
  { id: 'country-sourdough', name: 'Country Sourdough', min: 7, max: 9, unit: 'per loaf' },
  { id: 'seeded-rye', name: 'Seeded Rye', min: 8, max: 10, unit: 'per loaf' },
  { id: 'honey-wheat', name: 'Honey Whole Wheat Sandwich Loaf', min: 6, max: 8, unit: 'per loaf' },
  { id: 'baguette', name: 'French Baguette', min: 3, max: 4, unit: 'each' },
  { id: 'signature-loaf', name: 'Signature Loaf', min: 9, max: 11, unit: 'per loaf' },
  { id: 'butter-croissants', name: 'Butter Croissants', min: 3.5, max: 4.5, unit: 'each' },
  { id: 'morning-buns', name: 'Cinnamon Morning Buns', min: 4, max: 5, unit: 'each' },
  { id: 'fruit-danish', name: 'Seasonal Fruit Danish', min: 4, max: 5, unit: 'each' },
  { id: 'layer-cakes', name: 'Celebration Layer Cakes', min: 35, max: 75, unit: 'per cake', bigCake: true },
  { id: 'event-cakes', name: 'Custom Event Cakes', min: 90, max: null, quoted: true, unit: 'per cake', bigCake: true },
  { id: 'loaf-cakes', name: 'Loaf Cakes', min: 12, max: 16, unit: 'each' },
  { id: 'chunk-cookies', name: 'Brown Butter Chocolate Chunk Cookies', min: 3, max: 3, unit: 'each' },
  { id: 'cookie-platters', name: 'Event Cookie Platters', min: 30, max: 60, unit: 'per platter' }
];

/* OBJECT: opening hours by weekday number (0 is Sunday). null means closed.
   These match the Hours of Operation table on the contact page. */
const SHOP_HOURS = {
  0: { open: '07:00', close: '15:00' },
  1: null,
  2: { open: '06:30', close: '18:00' },
  3: { open: '06:30', close: '18:00' },
  4: { open: '06:30', close: '18:00' },
  5: { open: '06:30', close: '18:00' },
  6: { open: '07:00', close: '15:00' }
};

/* OBJECT: the three request types on the form, with the notice each needs. */
const REQUEST_TYPES = {
  'pre-order': {
    label: 'Pre-order for pickup',
    noticeDays: 2,
    noticeText: "Pre-orders need 48 hours' notice."
  },
  'custom-cake': {
    label: 'Custom cake or event order',
    noticeDays: 3,
    noticeText: "Custom cakes need 72 hours' notice."
  },
  'general-question': {
    label: 'General question',
    noticeDays: 0,
    noticeText: ''
  }
};

/* OBJECT: plain-language names for the form fields, used in messages. */
const FIELD_LABELS = {
  'full-name': 'Full name',
  'email': 'Email address',
  'phone': 'Phone number',
  'request-type': 'Request type',
  'pickup-date': 'Pickup date',
  'pickup-time': 'Pickup time',
  'guest-count': 'Number of guests',
  'item-details': 'Item details',
  'allergy-notes': 'Allergy notes'
};

/* The visitor's list: an ARRAY of { id, qty } objects. It is loaded from
   localStorage when the page opens and saved after every change. */
let preOrderList = [];


/* ---------- 2. Small helpers ---------- */

/* Builds an element. Text goes in with textContent, never innerHTML. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([name, value]) => {
    if (name === 'text') {
      node.textContent = value;
    } else {
      node.setAttribute(name, value);
    }
  });
  children.forEach((child) => node.append(child));
  return node;
}

function findProduct(id) {
  return products.find((product) => product.id === id);
}

function findEntry(id) {
  return preOrderList.find((entry) => entry.id === id);
}

function totalQty() {
  return preOrderList.reduce((sum, entry) => sum + entry.qty, 0);
}

function pluralItems(count) {
  return `${count} ${count === 1 ? 'item' : 'items'}`;
}

function clampQty(value) {
  const qty = Math.round(Number(value));
  if (!Number.isFinite(qty)) {
    return 1;
  }
  return Math.min(MAX_QTY, Math.max(1, qty));
}

function money(amount) {
  const rounded = Math.round(amount * 100) / 100;
  return Number.isInteger(rounded) ? `$${rounded}` : `$${rounded.toFixed(2)}`;
}

function describePrice(product) {
  if (product.quoted) {
    return `From ${money(product.min)}, quoted by request`;
  }
  if (product.min === product.max) {
    return `${money(product.min)} ${product.unit}`;
  }
  return `${money(product.min)} to ${money(product.max)} ${product.unit}`;
}

/* Adds up the low and high price for everything on the list. Items that are
   quoted by request are left out of the numbers and flagged instead. */
function calcEstimate(list) {
  const estimate = { min: 0, max: 0, hasPriced: false, hasQuoted: false };
  list.forEach((entry) => {
    const product = findProduct(entry.id);
    if (!product) {
      return;
    }
    if (product.quoted) {
      estimate.hasQuoted = true;
      return;
    }
    estimate.hasPriced = true;
    estimate.min += product.min * entry.qty;
    estimate.max += product.max * entry.qty;
  });
  return estimate;
}

function describeEstimate(estimate) {
  if (!estimate.hasPriced) {
    return 'The items on your list are priced by request. We will quote you when we reply.';
  }
  const range = estimate.min === estimate.max
    ? money(estimate.min)
    : `${money(estimate.min)} to ${money(estimate.max)}`;
  const extra = estimate.hasQuoted ? ', plus items quoted by request' : '';
  return `Estimated total: ${range}${extra}. We confirm your final price when we reply.`;
}

/* "2026-12-14" -> a Date at midnight in the visitor's own time zone. */
function parseDateInput(value) {
  const parts = value.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return null;
  }
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  date.setFullYear(parts[0]);
  return date;
}

function toDateInputValue(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function formatDate(date) {
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

function weekdayName(date) {
  return date.toLocaleDateString('en-US', { weekday: 'long' });
}

/* "06:30" -> "6:30 a.m." */
function formatTime(value) {
  const [hours, minutes] = value.split(':').map(Number);
  const suffix = hours >= 12 ? 'p.m.' : 'a.m.';
  const twelveHour = hours % 12 === 0 ? 12 : hours % 12;
  return `${twelveHour}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

/* A hidden live region lets screen readers hear what changed. */
function createLiveRegion() {
  const region = el('div', {
    id: 'live-region',
    class: 'visually-hidden',
    role: 'status',
    'aria-live': 'polite'
  });
  document.body.append(region);
}

function announce(message) {
  const region = document.getElementById('live-region');
  if (!region) {
    return;
  }
  region.textContent = '';
  window.setTimeout(() => {
    region.textContent = message;
  }, 50);
}


/* ---------- 3. Saving and loading (localStorage) ---------- */

/* Reads the saved list. Anything missing, damaged, or unrecognized is thrown
   away so a bad value can never break the page. */
function loadList() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const clean = [];
    parsed.forEach((entry) => {
      const known = entry && typeof entry.id === 'string' && findProduct(entry.id);
      const duplicate = known && clean.some((item) => item.id === entry.id);
      if (known && !duplicate) {
        clean.push({ id: entry.id, qty: clampQty(entry.qty) });
      }
    });
    return clean;
  } catch (error) {
    return [];
  }
}

function saveList() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preOrderList));
  } catch (error) {
    /* Storage can be blocked (private browsing, full disk). The list still
       works on this page, it just will not carry over to the next one. */
  }
}


/* ---------- 4. Changing the list ---------- */

function commitList(message) {
  saveList();
  renderAll();
  announce(message);
}

function addItem(id) {
  const product = findProduct(id);
  if (!product || findEntry(id)) {
    return;
  }
  preOrderList.push({ id, qty: 1 });
  commitList(`${product.name} added. ${pluralItems(totalQty())} on your pre-order list.`);
}

function removeItem(id) {
  const product = findProduct(id);
  if (!product) {
    return;
  }
  preOrderList = preOrderList.filter((entry) => entry.id !== id);
  commitList(`${product.name} removed. ${pluralItems(totalQty())} on your pre-order list.`);
}

function toggleItem(id) {
  if (findEntry(id)) {
    removeItem(id);
  } else {
    addItem(id);
  }
}

function changeQty(id, change) {
  const entry = findEntry(id);
  const product = findProduct(id);
  if (!entry || !product) {
    return;
  }
  const next = entry.qty + change;
  if (next > MAX_QTY) {
    announce(`The most you can add of one item is ${MAX_QTY}.`);
    return;
  }
  if (next < 1) {
    announce('The smallest quantity is 1. Use Remove to take it off your list.');
    return;
  }
  entry.qty = next;
  commitList(`${product.name}: quantity ${next}.`);
}

function clearList(message = 'Your pre-order list is empty.') {
  preOrderList = [];
  commitList(message);
}


/* ---------- 5. Showing the list on the page ---------- */

function renderAll() {
  updateNavCount();
  renderProductButtons();
  renderListPanel();
}

/* The number badge next to "Contact and Pre-Orders" in the navigation. */
function updateNavCount() {
  const badge = document.getElementById('nav-count');
  if (!badge) {
    return;
  }
  const total = totalQty();
  badge.textContent = '';
  if (total > 0) {
    badge.append(
      el('span', { 'aria-hidden': 'true', text: String(total) }),
      el('span', { class: 'visually-hidden', text: ` (${pluralItems(total)} on your pre-order list)` })
    );
  }
  badge.hidden = total === 0;
}

/* Adds an "Add to list" button to every element marked data-product, and
   keeps each button's label in step with the saved list. */
function renderProductButtons() {
  document.querySelectorAll('[data-product]').forEach((host) => {
    const product = findProduct(host.dataset.product);
    if (!product) {
      return;
    }
    let button = host.querySelector('.add-btn');
    if (!button) {
      button = el('button', { type: 'button', class: 'add-btn', 'data-add': product.id });
      placeButton(host, button);
    }
    const onList = Boolean(findEntry(product.id));
    button.textContent = '';
    button.append(
      onList ? 'Remove from list' : 'Add to list',
      el('span', { class: 'visually-hidden', text: `: ${product.name}` })
    );
    button.classList.toggle('is-saved', onList);
    host.classList.toggle('is-on-list', onList);
  });
}

/* Product cards are <div>s inside a <dl>, so their button goes in a <dd>.
   Anywhere else (the home page cookie, the figure's caption) it goes in a <p>.
   A <dd> outside a <dl> is invalid HTML and gets an unwanted left margin. */
function placeButton(host, button) {
  const insideDefinitionList = host.parentElement.tagName === 'DL';
  const wrapper = insideDefinitionList
    ? el('dd', { class: 'item-action' })
    : el('p', { class: 'item-action' });
  wrapper.append(button);
  const caption = host.querySelector('figcaption');
  (caption || host).append(wrapper);
}

function renderListPanel() {
  const panel = document.getElementById('my-list');
  if (!panel) {
    return;
  }
  panel.hidden = false;

  const hasItems = preOrderList.length > 0;
  const listEl = document.getElementById('list-items');
  listEl.textContent = '';
  preOrderList.forEach((entry) => listEl.append(buildListItem(entry)));

  document.getElementById('list-empty').hidden = hasItems;
  document.getElementById('list-summary').hidden = !hasItems;
  document.getElementById('list-estimate').hidden = !hasItems;
  document.getElementById('list-actions').hidden = !hasItems;

  if (hasItems) {
    const kinds = preOrderList.length;
    document.getElementById('list-summary').textContent =
      `${pluralItems(totalQty())} saved (${kinds} ${kinds === 1 ? 'product' : 'products'}). ` +
      'Your list is saved in this browser, so it will still be here when you come back.';
    document.getElementById('list-estimate').textContent =
      describeEstimate(calcEstimate(preOrderList));
  }
}

function buildListItem(entry) {
  const product = findProduct(entry.id);
  const atMin = entry.qty <= 1;
  const atMax = entry.qty >= MAX_QTY;

  const info = el('div', { class: 'list-info' },
    el('span', { class: 'list-name', text: product.name }),
    el('span', { class: 'list-price', text: describePrice(product) })
  );

  const stepper = el('div', {
    class: 'qty',
    role: 'group',
    'aria-label': `Quantity for ${product.name}`
  },
  el('button', {
    type: 'button',
    class: 'qty-btn',
    'data-action': 'dec',
    'data-id': product.id,
    'aria-label': `Decrease quantity: ${product.name}`,
    'aria-disabled': String(atMin),
    text: '−'
  }),
  el('span', { class: 'qty-value', text: String(entry.qty) }),
  el('button', {
    type: 'button',
    class: 'qty-btn',
    'data-action': 'inc',
    'data-id': product.id,
    'aria-label': `Increase quantity: ${product.name}`,
    'aria-disabled': String(atMax),
    text: '+'
  }));

  const removeBtn = el('button', {
    type: 'button',
    class: 'button-outline',
    'data-action': 'remove',
    'data-id': product.id,
    'aria-label': `Remove: ${product.name}`,
    text: 'Remove'
  });

  return el('li', { class: 'list-item' },
    info,
    el('div', { class: 'list-controls' }, stepper, removeBtn)
  );
}


/* ---------- 6. Contact form: pre-filling ---------- */

/* "2 x Country Sourdough" on one line per item. */
function buildSummaryText(list) {
  return list
    .map((entry) => `${entry.qty} x ${findProduct(entry.id).name}`)
    .join('\n');
}

function getRequestType(form) {
  return form.elements['request-type'].value;
}

/* Fills in the form from the saved list. Text the visitor already typed is
   never overwritten. */
function prefillForm(form) {
  if (preOrderList.length === 0) {
    return;
  }
  const details = form.elements['item-details'];
  if (details.value.trim() !== '') {
    return;
  }
  details.value = buildSummaryText(preOrderList);

  /* Cakes need 72 hours' notice, everything else 48. */
  if (getRequestType(form) === '') {
    const hasBigCake = preOrderList.some((entry) => findProduct(entry.id).bigCake);
    const type = hasBigCake ? 'custom-cake' : 'pre-order';
    form.querySelector(`input[name="request-type"][value="${type}"]`).checked = true;
  }

  document.getElementById('list-note-text').textContent =
    `We filled in your item details from your pre-order list (${pluralItems(totalQty())}). ` +
    'You can edit the text before you send it.';
  document.getElementById('list-note').hidden = false;
}

/* Greys out dates in the date picker that are too soon for the request type. */
function updatePickupMin(form) {
  const dateInput = form.elements['pickup-date'];
  const type = REQUEST_TYPES[getRequestType(form)];
  if (type && type.noticeDays > 0) {
    dateInput.min = toDateInputValue(addDays(startOfToday(), type.noticeDays));
  } else {
    dateInput.removeAttribute('min');
  }
}


/* ---------- 7. Contact form: validation ---------- */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_PATTERN = /^\d{3}-\d{3}-\d{4}$/;

/* OBJECT of functions: one validator per field. Each one gets the form and
   returns an error message, or an empty string when the field is fine. The
   order of the keys is the order of the fields on the page. */
const validators = {
  'full-name': (form) => {
    const value = form.elements['full-name'].value.trim();
    if (value === '') {
      return 'Please enter your full name.';
    }
    if (value.length < 2) {
      return 'Your name needs at least 2 characters.';
    }
    if (value.length > 60) {
      return 'Please keep your name to 60 characters or fewer.';
    }
    return '';
  },

  'email': (form) => {
    const value = form.elements['email'].value.trim();
    if (value === '') {
      return 'Please enter your email address so we can reply.';
    }
    if (!EMAIL_PATTERN.test(value)) {
      return "That email doesn't look right. Use a format like name@example.com.";
    }
    return '';
  },

  'phone': (form) => {
    const value = form.elements['phone'].value.trim();
    if (value !== '' && !PHONE_PATTERN.test(value)) {
      return 'Please use the format 555-555-0142, or leave the phone number blank.';
    }
    return '';
  },

  'request-type': (form) => {
    if (getRequestType(form) === '') {
      return 'Please choose what kind of request this is.';
    }
    return '';
  },

  'pickup-date': (form) => {
    const input = form.elements['pickup-date'];
    const type = REQUEST_TYPES[getRequestType(form)];
    if (input.validity.badInput) {
      return 'That date looks unfinished. Enter the month, day, and year.';
    }
    /* A general question needs no pickup date, and neither does a form with
       no request type chosen yet (that field shows its own message). */
    if (!type || type.noticeDays === 0) {
      return '';
    }
    if (input.value === '') {
      return 'Please choose a pickup date.';
    }
    const date = parseDateInput(input.value);
    if (!date) {
      return 'That date is not valid. Please choose a pickup date.';
    }
    const earliest = addDays(startOfToday(), type.noticeDays);
    if (date < earliest) {
      return `${type.noticeText} Please choose ${formatDate(earliest)} or later.`;
    }
    if (SHOP_HOURS[date.getDay()] === null) {
      return "We're closed on Mondays. Please choose a day from Tuesday to Sunday.";
    }
    return '';
  },

  'pickup-time': (form) => {
    const input = form.elements['pickup-time'];
    if (input.validity.badInput) {
      return 'That time looks unfinished. Enter the hour, minutes, and a.m. or p.m.';
    }
    if (input.value === '') {
      return '';
    }
    /* Use that day's hours when a date is chosen, otherwise the widest range. */
    const date = parseDateInput(form.elements['pickup-date'].value);
    let hours = { open: '06:30', close: '18:00' };
    let dayText = '';
    if (date) {
      hours = SHOP_HOURS[date.getDay()];
      dayText = ` on ${weekdayName(date)}`;
    }
    if (hours === null) {
      return ''; /* closed Monday: the date field already explains it */
    }
    if (input.value < hours.open || input.value > hours.close) {
      return `We're open ${formatTime(hours.open)} to ${formatTime(hours.close)}${dayText}. ` +
        'Please choose a time in that range.';
    }
    return '';
  },

  'guest-count': (form) => {
    const input = form.elements['guest-count'];
    const message = 'Please enter a whole number of guests from 1 to 300.';
    if (input.validity.badInput) {
      return message;
    }
    if (input.value.trim() === '') {
      return '';
    }
    const count = Number(input.value);
    if (!Number.isInteger(count) || count < 1 || count > 300) {
      return message;
    }
    return '';
  },

  'item-details': (form) => {
    const length = form.elements['item-details'].value.trim().length;
    if (length === 0) {
      return "Please list the items you'd like, or write your question.";
    }
    if (length < 10) {
      return `Please add a little more detail (at least 10 characters). You have ${length} so far.`;
    }
    if (length > 500) {
      return `That is ${length} characters. Please shorten it to 500 or fewer.`;
    }
    return '';
  },

  'allergy-notes': (form) => {
    const length = form.elements['allergy-notes'].value.trim().length;
    if (length > 300) {
      return `Please keep allergy notes to 300 characters or fewer (you have ${length}).`;
    }
    return '';
  }
};

/* When one field changes, these fields may need to be checked again. */
const DEPENDENT_FIELDS = {
  'request-type': ['pickup-date', 'pickup-time'],
  'pickup-date': ['pickup-time']
};

/* Finds (or creates) the paragraph that holds a field's error message, and
   links it to the field with aria-describedby so screen readers read it. */
function getErrorElement(field) {
  const errorId = `${field.id}-error`;
  let error = document.getElementById(errorId);
  if (error) {
    return error;
  }
  error = el('p', { class: 'field-error', id: errorId, 'aria-live': 'polite' });
  error.hidden = true;
  if (field.tagName === 'FIELDSET') {
    field.append(error);
  } else {
    field.insertAdjacentElement('afterend', error);
  }
  const describedBy = (field.getAttribute('aria-describedby') || '').split(' ').filter(Boolean);
  describedBy.push(errorId);
  field.setAttribute('aria-describedby', describedBy.join(' '));
  return error;
}

function showError(field, message) {
  const error = getErrorElement(field);
  error.textContent = message;
  error.hidden = false;
  field.setAttribute('aria-invalid', 'true');
}

function clearError(field) {
  const error = getErrorElement(field);
  error.textContent = '';
  error.hidden = true;
  field.removeAttribute('aria-invalid');
}

/* Runs one field's validator and shows or clears its message. */
function validateField(id, form) {
  const field = document.getElementById(id);
  const message = validators[id](form);
  if (message) {
    showError(field, message);
  } else {
    clearError(field);
  }
  return message === '';
}

/* Re-checks fields that depend on the one that just changed, but only when
   they already hold a value or already show an error. */
function revalidateDependents(id, form) {
  (DEPENDENT_FIELDS[id] || []).forEach((dependentId) => {
    const field = document.getElementById(dependentId);
    const hasValue = form.elements[dependentId].value !== '';
    if (hasValue || field.getAttribute('aria-invalid') === 'true') {
      validateField(dependentId, form);
    }
  });
}

function clearAllErrors() {
  Object.keys(validators).forEach((id) => clearError(document.getElementById(id)));
  document.getElementById('form-status').textContent = '';
}

/* Which validated field does this form control belong to? */
function fieldIdFor(target) {
  if (target.name === 'request-type') {
    return 'request-type';
  }
  return validators[target.id] ? target.id : null;
}

function focusField(id, form) {
  if (id === 'request-type') {
    form.querySelector('input[name="request-type"]').focus();
  } else {
    document.getElementById(id).focus();
  }
}


/* ---------- 8. Contact form: submitting ---------- */

function handleSubmit(event) {
  event.preventDefault(); /* nothing is ever sent from an invalid form */
  const form = event.currentTarget;
  const status = document.getElementById('form-status');

  /* Check every field, so all the problems show at once. */
  const invalidIds = Object.keys(validators).filter((id) => !validateField(id, form));

  if (invalidIds.length > 0) {
    const names = invalidIds.map((id) => FIELD_LABELS[id]).join(', ');
    const count = invalidIds.length;
    status.textContent =
      `Please fix ${count} ${count === 1 ? 'problem' : 'problems'} before sending: ${names}.`;
    focusField(invalidIds[0], form);
    return;
  }

  status.textContent = '';
  showSuccess(form);
}

function showSuccess(form) {
  const value = (id) => form.elements[id].value.trim();
  const type = REQUEST_TYPES[getRequestType(form)];
  const date = parseDateInput(value('pickup-date'));

  const rows = [
    ['Name', value('full-name')],
    ['Email', value('email')],
    ['Phone', value('phone')],
    ['Request type', type.label],
    ['Pickup date', date ? `${weekdayName(date)}, ${formatDate(date)}` : ''],
    ['Pickup time', value('pickup-time') ? formatTime(value('pickup-time')) : ''],
    ['Guests', value('guest-count')],
    ['Items or question', value('item-details')],
    ['Allergy notes', value('allergy-notes')]
  ].filter(([, text]) => text !== '');

  const summary = document.getElementById('success-summary');
  summary.textContent = '';
  rows.forEach(([label, text]) => {
    summary.append(el('li', {}, el('strong', { text: `${label}: ` }), el('span', { text })));
  });

  const firstName = value('full-name').split(' ')[0];
  document.getElementById('success-message').textContent =
    `Thank you, ${firstName}! Every field passed our checks. Here is what we have:`;

  form.reset();
  clearAllErrors();
  updatePickupMin(form);
  document.getElementById('list-note').hidden = true;
  form.hidden = true;

  /* The list has become a request, so it is cleared from storage. */
  clearList('Your request is ready and your saved list has been cleared.');

  const panel = document.getElementById('form-success');
  panel.hidden = false;
  panel.focus();
}

function startNewRequest() {
  const form = document.getElementById('preorder-form');
  document.getElementById('form-success').hidden = true;
  form.hidden = false;
  form.elements['full-name'].focus();
}


/* ---------- 9. Event wiring and start-up ---------- */

/* One click listener for the whole page (event delegation). */
function handleClick(event) {
  const addButton = event.target.closest('[data-add]');
  if (addButton) {
    toggleItem(addButton.dataset.add);
    return;
  }

  const actionButton = event.target.closest('[data-action]');
  if (!actionButton) {
    return;
  }
  const { action, id } = actionButton.dataset;

  if (action === 'inc' || action === 'dec') {
    changeQty(id, action === 'inc' ? 1 : -1);
    const same = document.querySelector(`[data-action="${action}"][data-id="${id}"]`);
    if (same) {
      same.focus();
    }
  } else if (action === 'remove') {
    removeItem(id);
    document.getElementById('list-heading').focus();
  } else if (action === 'clear') {
    clearList();
    document.getElementById('list-heading').focus();
  }
}

/* Live feedback while filling in the form. */

/* Pressing the mouse on a control moves focus off the field being edited
   before the click finishes. If that field's error message appeared right
   then, it would push the page down, the control under the mouse would
   move, and the click would miss (the radio would stay unchecked, or "Send"
   would do nothing). So while a mouse button is down, checks are saved up
   and run a moment after the button is released. */
let pointerIsDown = false;
const postponedChecks = new Map(); /* "type:id" -> [id, type] */

function checkFieldAfterEvent(id, type, form) {
  const field = document.getElementById(id);
  const isInvalid = field.getAttribute('aria-invalid') === 'true';
  const hasValue = id !== 'request-type' && form.elements[id].value.trim() !== '';
  /* "change" fires when a choice is made; "focusout" when leaving a field. */
  const shouldCheck = type === 'change'
    ? ['request-type', 'pickup-date', 'pickup-time', 'guest-count'].includes(id)
    : hasValue || isInvalid;
  if (shouldCheck) {
    validateField(id, form);
    revalidateDependents(id, form);
  }
}

function runPostponedChecks() {
  const form = document.getElementById('preorder-form');
  postponedChecks.forEach(([id, type]) => checkFieldAfterEvent(id, type, form));
  postponedChecks.clear();
}

function releasePointer() {
  pointerIsDown = false;
  window.setTimeout(runPostponedChecks, 0);
}

function handleFieldEvent(event) {
  const form = event.currentTarget;
  const id = fieldIdFor(event.target);
  if (!id) {
    return;
  }

  if (event.type === 'input') {
    /* While typing, only update a message that is already showing. */
    if (document.getElementById(id).getAttribute('aria-invalid') === 'true') {
      validateField(id, form);
    }
    return;
  }

  if (id === 'request-type') {
    updatePickupMin(form);
  }
  if (pointerIsDown) {
    postponedChecks.set(`${event.type}:${id}`, [id, event.type]);
    return;
  }
  checkFieldAfterEvent(id, event.type, form);
}

function initContactForm() {
  const form = document.getElementById('preorder-form');
  if (!form) {
    return;
  }
  /* JavaScript now does the checking, so the browser's own pop-up messages
     are turned off. Without JavaScript they still work as a fallback. */
  form.noValidate = true;
  form.addEventListener('submit', handleSubmit);
  form.addEventListener('input', handleFieldEvent);
  form.addEventListener('change', handleFieldEvent);
  form.addEventListener('focusout', handleFieldEvent);

  document.addEventListener('mousedown', () => { pointerIsDown = true; });
  document.addEventListener('mouseup', releasePointer);
  /* If the mouse is released outside the window, do not stay stuck. */
  document.addEventListener('keydown', () => { if (pointerIsDown) { releasePointer(); } });
  window.addEventListener('blur', () => { if (pointerIsDown) { releasePointer(); } });

  document.getElementById('new-request').addEventListener('click', startNewRequest);

  prefillForm(form);
  updatePickupMin(form);
}

function init() {
  document.documentElement.classList.add('js');
  createLiveRegion();
  preOrderList = loadList();
  renderAll();
  initContactForm();

  document.addEventListener('click', handleClick);

  /* Keep other open tabs and back/forward page restores up to date. */
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) {
      preOrderList = loadList();
      renderAll();
    }
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      preOrderList = loadList();
      renderAll();
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
