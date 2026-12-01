(() => {
  'use strict';

  const STORAGE_KEY = 'work-schedule.tasks.v1';
  const DAY_NAMES = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์', 'อาทิตย์'];
  const CATEGORY_LABELS = { work: 'งาน', meeting: 'ประชุม', shift: 'กะงาน', personal: 'ส่วนตัว' };

  const $ = (sel) => document.querySelector(sel);
  const weekEl = $('#week');
  const rangeLabel = $('#rangeLabel');
  const filterPerson = $('#filterPerson');
  const personList = $('#personList');
  const summaryText = $('#summaryText');
  const dialog = $('#taskDialog');
  const form = $('#taskForm');
  const formError = $('#formError');
  const deleteBtn = $('#deleteBtn');

  let tasks = load();
  let weekStart = startOfWeek(new Date());
  let editingId = null;

  // ---------- storage ----------
  function load() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(data) ? data.filter(isValidTask) : [];
    } catch {
      return [];
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      alert('บันทึกข้อมูลไม่สำเร็จ (เบราว์เซอร์อาจปิดการจัดเก็บข้อมูล)');
    }
  }

  function isValidTask(t) {
    return t && typeof t.id === 'string' && typeof t.title === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.date);
  }

  // ---------- dates ----------
  function toISO(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function startOfWeek(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const offset = (x.getDay() + 6) % 7; // Monday = 0
    x.setDate(x.getDate() - offset);
    return x;
  }

  function addDays(d, n) {
    const x = new Date(d);
    x.setDate(x.getDate() + n);
    return x;
  }

  const thaiDate = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short' });
  const thaiDateLong = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });

  // ---------- render ----------
  function render() {
    const todayISO = toISO(new Date());
    const end = addDays(weekStart, 6);
    rangeLabel.textContent = `${thaiDate.format(weekStart)} – ${thaiDateLong.format(end)}`;

    renderPeople();
    const person = filterPerson.value;

    weekEl.replaceChildren();
    let total = 0, done = 0;

    for (let i = 0; i < 7; i++) {
      const date = addDays(weekStart, i);
      const iso = toISO(date);
      const dayTasks = tasks
        .filter((t) => t.date === iso && (!person || t.person === person))
        .sort(compareTasks);
      total += dayTasks.length;
      done += dayTasks.filter((t) => t.done).length;

      const day = document.createElement('section');
      day.className = 'day' + (iso === todayISO ? ' today' : '');

      const head = document.createElement('div');
      head.className = 'day-head';
      head.innerHTML = `<span class="name"></span><span class="date"></span>`;
      head.querySelector('.name').textContent = DAY_NAMES[i];
      head.querySelector('.date').textContent = thaiDate.format(date);

      const body = document.createElement('div');
      body.className = 'day-body';
      body.dataset.date = iso;
      dayTasks.forEach((t) => body.appendChild(renderTask(t)));

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'add-day';
      addBtn.textContent = '+ เพิ่ม';
      addBtn.addEventListener('click', () => openDialog(null, iso));
      body.appendChild(addBtn);

      setupDropZone(body);
      day.append(head, body);
      weekEl.appendChild(day);
    }

    summaryText.textContent = total
      ? `ทั้งหมด ${total} งาน · เสร็จแล้ว ${done} · คงเหลือ ${total - done}`
      : 'ยังไม่มีงานในสัปดาห์นี้ กด "+ เพิ่มงาน" เพื่อเริ่มต้น';
  }

  function compareTasks(a, b) {
    return (a.start || '99:99').localeCompare(b.start || '99:99') || a.title.localeCompare(b.title, 'th');
  }

  function renderTask(t) {
    const el = document.createElement('div');
    el.className = 'task' + (t.done ? ' done' : '');
    el.dataset.cat = CATEGORY_LABELS[t.category] ? t.category : 'work';
    el.draggable = true;

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !!t.done;
    cb.setAttribute('aria-label', 'ทำเครื่องหมายว่าเสร็จ');
    cb.addEventListener('click', (e) => e.stopPropagation());
    cb.addEventListener('change', () => {
      t.done = cb.checked;
      save();
      render();
    });

    const info = document.createElement('div');
    info.className = 'info';
    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = t.title;
    const meta = document.createElement('div');
    meta.className = 'meta';
    const time = t.start ? (t.end ? `${t.start}–${t.end}` : t.start) : '';
    meta.textContent = [time, CATEGORY_LABELS[t.category], t.person].filter(Boolean).join(' · ');
    info.append(title, meta);

    el.append(cb, info);
    if (t.note) el.title = t.note;
    el.addEventListener('click', () => openDialog(t.id));
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', t.id);
      e.dataTransfer.effectAllowed = 'move';
    });
    return el;
  }

  function setupDropZone(body) {
    body.addEventListener('dragover', (e) => {
      e.preventDefault();
      body.classList.add('drag-over');
    });
    body.addEventListener('dragleave', () => body.classList.remove('drag-over'));
    body.addEventListener('drop', (e) => {
      e.preventDefault();
      body.classList.remove('drag-over');
      const t = tasks.find((x) => x.id === e.dataTransfer.getData('text/plain'));
      if (t && t.date !== body.dataset.date) {
        t.date = body.dataset.date;
        save();
        render();
      }
    });
  }

  function renderPeople() {
    const people = [...new Set(tasks.map((t) => t.person).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th'));
    const current = filterPerson.value;
    filterPerson.replaceChildren(new Option('ทุกคน', ''));
    personList.replaceChildren();
    people.forEach((p) => {
      filterPerson.appendChild(new Option(p, p));
      const o = document.createElement('option');
      o.value = p;
      personList.appendChild(o);
    });
    filterPerson.value = people.includes(current) ? current : '';
  }

  // ---------- dialog ----------
  function openDialog(id, date) {
    editingId = id;
    form.reset();
    formError.hidden = true;
    const t = id ? tasks.find((x) => x.id === id) : null;
    $('#dialogTitle').textContent = t ? 'แก้ไขงาน' : 'เพิ่มงาน';
    deleteBtn.hidden = !t;
    const f = form.elements;
    f.title.value = t?.title ?? '';
    f.date.value = t?.date ?? date ?? toISO(new Date());
    f.start.value = t?.start ?? '';
    f.end.value = t?.end ?? '';
    f.person.value = t?.person ?? filterPerson.value;
    f.category.value = t?.category ?? 'work';
    f.note.value = t?.note ?? '';
    f.done.checked = !!t?.done;
    dialog.showModal();
    f.title.focus();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements;
    const data = {
      title: f.title.value.trim(),
      date: f.date.value,
      start: f.start.value,
      end: f.end.value,
      person: f.person.value.trim(),
      category: f.category.value,
      note: f.note.value.trim(),
      done: f.done.checked,
    };
    if (!data.title || !data.date) return showError('กรุณากรอกชื่องานและวันที่');
    if (data.end && !data.start) return showError('กรุณาระบุเวลาเริ่ม');
    if (data.start && data.end && data.end <= data.start) return showError('เวลาสิ้นสุดต้องหลังเวลาเริ่ม');

    if (editingId) {
      Object.assign(tasks.find((x) => x.id === editingId), data);
    } else {
      tasks.push({ id: newId(), ...data });
    }
    save();
    dialog.close();
    // jump to the week of the saved task so it is visible
    weekStart = startOfWeek(new Date(data.date + 'T00:00:00'));
    render();
  });

  function showError(msg) {
    formError.textContent = msg;
    formError.hidden = false;
  }

  function newId() {
    return (crypto.randomUUID && crypto.randomUUID()) || Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  deleteBtn.addEventListener('click', () => {
    if (!editingId || !confirm('ลบงานนี้ใช่หรือไม่?')) return;
    tasks = tasks.filter((x) => x.id !== editingId);
    save();
    dialog.close();
    render();
  });

  $('#cancelBtn').addEventListener('click', () => dialog.close());

  // ---------- toolbar ----------
  $('#prevBtn').addEventListener('click', () => { weekStart = addDays(weekStart, -7); render(); });
  $('#nextBtn').addEventListener('click', () => { weekStart = addDays(weekStart, 7); render(); });
  $('#todayBtn').addEventListener('click', () => { weekStart = startOfWeek(new Date()); render(); });
  $('#addBtn').addEventListener('click', () => openDialog(null));
  filterPerson.addEventListener('change', render);

  $('#exportBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ตารางงาน-${toISO(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  $('#importInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data)) throw new Error('bad format');
      const valid = data.filter(isValidTask);
      if (!confirm(`นำเข้า ${valid.length} งาน และแทนที่ข้อมูลเดิมทั้งหมด?`)) return;
      tasks = valid;
      save();
      render();
    } catch {
      alert('ไฟล์ไม่ถูกต้อง');
    }
  });

  render();
})();
