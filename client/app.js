const API = 'http://localhost:3002';

async function api(path, opts) {
  const res = await fetch(API + path, { headers: { 'Content-Type': 'application/json' }, ...opts });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`${res.status} ${txt}`);
  }
  return res.json();
}

async function loadItems() {
  const items = await api('/items');
  const list = document.getElementById('items-list');
  const rentSelect = document.getElementById('rent-item');
  list.innerHTML = '';
  rentSelect.innerHTML = '<option value="">— choose —</option>';
  items.forEach(it => {
    const div = document.createElement('div');
    div.className = 'item';
    div.innerHTML = `<div>
      <strong>${it.name}</strong> <div class="small">${it.description || ''}</div>
      <div class="small">Total: ${it.total}</div>
    </div><div class="small">id:${it.id}</div>`;
    list.appendChild(div);
    const opt = document.createElement('option'); opt.value = it.id; opt.textContent = `${it.name} (total ${it.total})`;
    rentSelect.appendChild(opt);
  });
}

async function loadRentals() {
  const rentals = await api('/rentals?active=1');
  const list = document.getElementById('rentals-list');
  list.innerHTML = '';
  rentals.forEach(r => {
    const div = document.createElement('div');
    div.className = 'rental';
    div.innerHTML = `<div>
      <strong>${r.item_name}</strong> — ${r.user} (${r.qty})
      <div class="small">${new Date(r.start).toLocaleString()} → ${new Date(r.end).toLocaleString()}</div>
    </div>
    <div>
      <button onclick="returnRental(${r.id})">Return</button>
    </div>`;
    list.appendChild(div);
  });
}

async function createItem() {
  const name = document.getElementById('item-name').value.trim();
  const total = Number(document.getElementById('item-total').value || 0);
  if (!name || total < 1) return alert('Enter name and total qty');
  try {
    await api('/items', { method: 'POST', body: JSON.stringify({ name, total }) });
    document.getElementById('item-name').value = '';
    document.getElementById('item-total').value = '';
    await loadItems();
  } catch (e) { alert('Error: ' + e.message); }
}

async function doRent() {
  const itemId = Number(document.getElementById('rent-item').value);
  const user = document.getElementById('rent-user').value.trim();
  const qty = Number(document.getElementById('rent-qty').value || 1);
  const start = document.getElementById('rent-start').value;
  const end = document.getElementById('rent-end').value;
  if (!itemId || !user || !start || !end) return alert('Fill all fields');
  try {
    
    const s = new Date(start).toISOString();
    const e = new Date(end).toISOString();
    await api('/rentals', { method: 'POST', body: JSON.stringify({ item_id: itemId, user, qty, start: s, end: e }) });
    alert('Rented successfully');
    await loadRentals();
  } catch (err) {
    if (err.message.includes('409')) {
      alert('Not enough items available for chosen period');
    } else {
      alert('Error: ' + err.message);
    }
  }
}

async function returnRental(id) {
  if (!confirm('Mark as returned?')) return;
  try {
    await api(`/rentals/${id}/return`, { method: 'POST' });
    await loadRentals();
  } catch (e) { alert('Error: ' + e.message); }
}

document.getElementById('create-item').addEventListener('click', createItem);
document.getElementById('do-rent').addEventListener('click', doRent);

(async function init(){
  try {
    await loadItems();
    await loadRentals();
  } catch (e) {
    console.error(e);
    alert('Error loading: ' + e.message);
  }
})();
