/* Green Train Center — course registration page */

// Where applications go: the bot backend in /bot (a Cloudflare Worker), e.g.
// 'https://gtc-register-bot.<account>.workers.dev/apply'. While it is empty, the form
// opens the visitor's mail app with the application pre-filled to FORM_EMAIL.
const FORM_ENDPOINT = 'https://gtc-register-bot.sharifzadebilal.workers.dev/apply';
const FORM_EMAIL = 'info@greentraincenter.com';
const COURSE = 'Cybersecurity BootCamp (from Zero to Hero)';

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Preloader: plays on every load, lifts when page + animation are done ---------- */
(() => {
  const minTime = new Promise(r => setTimeout(r, reduced ? 250 : 2100));
  const pageReady = new Promise(r => {
    if (document.readyState === 'complete') r();
    else addEventListener('load', r, { once: true });
    setTimeout(r, 4500); // never hold the page hostage on a slow font/network
  });
  Promise.all([minTime, pageReady]).then(() => { root.classList.add('loaded'); dispatchEvent(new Event('gtc-loaded')); });
  // Back/forward cache restores skip the load event — show the page immediately
  addEventListener('pageshow', e => { if (e.persisted) root.classList.add('loaded'); });
})();

/* ---------- Program ---------- */
const PROGRAM = [
  ['Основы информационной безопасности', [
    'Понятие информационной и кибербезопасности. Основные цели и задачи.',
    'Конфиденциальность, целостность и доступность информации (CIA Triad).',
    'Информационные активы, угрозы, уязвимости и риски.',
    'Основные принципы защиты информации. Defense in Depth.',
    'Организационные и технические меры обеспечения информационной безопасности.',
    'Основы управления рисками информационной безопасности.']],
  ['Современные киберугрозы и методы атак', [
    'Современный ландшафт киберугроз. Основные категории нарушителей (Threat Actors).',
    'Вредоносное программное обеспечение: вирусы, трояны, ransomware, spyware, botnets.',
    'Социальная инженерия, фишинг и компрометация учётных данных.',
    'Основные методы атак на информационные системы.',
    'Сетевые атаки: DoS/DDoS, Spoofing, Man-in-the-Middle, Session Hijacking.',
    'Этапы реализации кибератак. Cyber Kill Chain.',
    'Использование MITRE ATT&CK для описания тактик и техник атакующих.',
    'Основы управления уязвимостями и оценки рисков.']],
  ['Основы сетевых технологий и протоколов', [
    'Основные принципы построения компьютерных сетей.',
    'Модели OSI и TCP/IP. Функции сетевых уровней.',
    'Ethernet, MAC-адресация и принципы коммутации.',
    'IP-адресация, подсети и основы маршрутизации.',
    'Протоколы TCP и UDP. Понятие сетевых портов и соединений.',
    'Сетевые протоколы ARP, ICMP, DHCP и DNS.',
    'Прикладные протоколы HTTP, HTTPS, FTP, SSH и SMTP.',
    'Основные уязвимости сетевых протоколов.']],
  ['Основы криптографии', [
    'История криптографии.',
    'Симметричное и асимметричное шифрование.',
    'Криптографические хеш-функции и контроль целостности.',
    'Цифровые подписи и сертификаты.',
    'Инфраструктура открытых ключей (PKI).']],
  ['Управление доступом', [
    'Идентификация, аутентификация и авторизация.',
    'Принципы AAA (Authentication, Authorization, Accounting).',
    'Модели управления доступом: DAC, MAC, RBAC и ABAC.',
    'Протоколы LDAP, Kerberos, RADIUS и TACACS+.',
    'Протокол EAP. Стандарт IEEE 802.1X.',
    'Многофакторная аутентификация (MFA).',
    'Концепции Least Privilege и Zero Trust.']],
  ['Защита сетевой инфраструктуры', [
    'Основные угрозы безопасности корпоративных сетей.',
    'Принципы сетевой сегментации. VLAN и VRF.',
    'Списки управления доступом ACL.',
    'Защита L2 и L3-инфраструктуры.',
    'Control Plane и Data Plane Protection.',
    'Принципы безопасного управления сетевыми устройствами. SSH, SNMPv3 и AAA.']],
  ['Межсетевое экранирование и системы предотвращения вторжений', [
    'Основные принципы межсетевого экранирования. Классификация МСЭ.',
    'Политики безопасности и правила фильтрации сетевого трафика.',
    'Технологии NAT и PAT.',
    'Принципы работы систем обнаружения и предотвращения вторжений (IDS/IPS).',
    'Сигнатурные и поведенческие методы обнаружения атак.',
    'Прокси-серверы. Контроль Email и Web-трафика.',
    'Web Application Firewall (WAF). Назначение и принципы работы.',
    'Основы проектирования защищённого сетевого периметра и DMZ.']],
  ['Технология VPN', [
    'Классификация VPN. Site-to-Site и Remote Access.',
    'Архитектура и основные компоненты IPsec.',
    'Протоколы IKE, ESP и основные режимы IPsec.',
    'Принципы построения Point-to-Point и Multipoint VPN.',
    'VPN на основе TLS.',
    'Безопасность удалённого доступа пользователей.',
    'Введение в современные подходы ZTNA и SASE.']],
  ['Клиентская безопасность', [
    'Задача безопасности клиентов. Операционные системы.',
    'Управление учётными записями, привилегиями и разрешениями.',
    'Усиление безопасности операционных систем (System Hardening).',
    'Управление обновлениями и исправлениями безопасности (Patch Management).',
    'Антивирусная защита, EPP и EDR.',
    'Основные угрозы веб-приложениям. Обзор OWASP Top 10.',
    'Основы безопасности облачных сред. Shared Responsibility Model.']],
  ['Мониторинг безопасности', [
    'Анатомия современной атаки.',
    'Источники событий безопасности и технологии мониторинга сетевого трафика.',
    'Анализ журналов событий и выявление подозрительной активности.',
    'Системы SIEM.',
    'Технологии XDR и SOAR.',
    'Центры мониторинга безопасности (SOC). Основные функции и роли специалистов.',
    'Основы Threat Intelligence и индикаторы компрометации (IoC).',
    'Метрики SOC.',
    'Жизненный цикл реагирования на инциденты информационной безопасности.']],
  ['Современные концепции ИБ', [
    'Политики, стандарты и процедуры информационной безопасности.',
    'Основы Security Governance, Risk and Compliance (GRC).',
    'Обзор ISO/IEC 27001, NIST Cybersecurity Framework и CIS Controls.',
    'Принципы построения комплексной системы информационной безопасности.',
    'Современные тенденции и направления развития кибербезопасности.']],
];

const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const plural = n => (n % 10 === 1 && n % 100 !== 11) ? 'тема'
  : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? 'темы' : 'тем';

const route = document.getElementById('route');
const routeList = document.getElementById('routeList');
routeList.innerHTML = PROGRAM.map(([title, topics], i) => `
  <li class="stop">
    <details${i === 0 ? ' open' : ''}>
      <summary>
        <span class="stop__n">${String(i + 1).padStart(2, '0')}</span>
        <span class="stop__t">${esc(title)}</span>
        <span class="stop__c">${topics.length} ${plural(topics.length)}</span>
        <span class="stop__x" aria-hidden="true"></span>
      </summary>
      <ul class="stop__body">${topics.map((t, k) => `<li style="--k:${k}">${esc(t)}</li>`).join('')}</ul>
    </details>
  </li>`).join('');

// Route line fills as the reader travels down the program
const stops = [...routeList.children];
let ticking = false;
function updateRoute() {
  ticking = false;
  const r = route.getBoundingClientRect();
  const p = Math.min(1, Math.max(0, (innerHeight * 0.6 - r.top - 28) / (r.height - 56)));
  route.style.setProperty('--p', p.toFixed(4));
  const reached = r.top + 28 + p * (r.height - 56);
  stops.forEach(s => s.classList.toggle('passed', s.getBoundingClientRect().top + 30 <= reached + 1));
}
const requestRoute = () => { if (!ticking) { ticking = true; requestAnimationFrame(updateRoute); } };
addEventListener('scroll', requestRoute, { passive: true });
addEventListener('resize', requestRoute);
routeList.addEventListener('toggle', requestRoute, true);
updateRoute();

/* ---------- Scroll reveal ---------- */
const io = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
}, { rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('.rv').forEach((el, i) => {
  if (el.parentElement.classList.contains('outcomes')) el.style.transitionDelay = `${(i % 2) * 80}ms`;
  io.observe(el);
});

/* ---------- Form ---------- */
const form = document.getElementById('regForm');
const done = document.getElementById('done');
const statusEl = document.getElementById('formStatus');
const submitBtn = document.getElementById('submitBtn');
const seats = document.getElementById('seats');

document.querySelectorAll('.stepper button').forEach(b => b.addEventListener('click', () => {
  const v = (parseInt(seats.value, 10) || 1) + Number(b.dataset.step);
  seats.value = Math.min(50, Math.max(1, v));
}));
seats.addEventListener('blur', () => { seats.value = Math.min(50, Math.max(1, parseInt(seats.value, 10) || 1)); });

// Phone: Tajikistan by default — prefill +992 and group digits as +992 XX XXX XX XX
const phone = form.elements.phone;
const fmtTj = v => {
  const d = v.replace(/\D/g, '');
  if (!d.startsWith('992')) return v; // another country code: leave as typed
  const r = d.slice(3, 12);
  return ['+992', r.slice(0, 2), r.slice(2, 5), r.slice(5, 7), r.slice(7, 9)].filter(Boolean).join(' ');
};
phone.addEventListener('focus', () => { if (!phone.value) phone.value = '+992 '; });
phone.addEventListener('blur', () => { if (phone.value.replace(/\D/g, '') === '992') phone.value = ''; });
phone.addEventListener('input', e => {
  if (e.inputType && e.inputType.startsWith('delete')) return;
  phone.value = fmtTj(phone.value);
});

const rules = {
  name: v => v.trim().length >= 2 ? '' : 'Укажите фамилию и имя.',
  email: v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'Введите почту в формате name@company.tj.',
  phone: v => { const d = v.replace(/\D/g, ''); return (d.startsWith('992') ? d.length === 12 : d.length >= 10) ? '' : 'Введите номер полностью, например +992 90 123 45 67.'; },
  consent: (_, el) => el.checked ? '' : 'Отметьте согласие, чтобы мы могли связаться с вами.',
};

function check(id) {
  const el = form.elements[id];
  const msg = rules[id](el.value, el);
  const err = document.getElementById(id + '-err');
  err.textContent = msg;
  err.hidden = !msg;
  el.setAttribute('aria-invalid', msg ? 'true' : 'false');
  if (msg) el.setAttribute('aria-describedby', id + '-err'); else el.removeAttribute('aria-describedby');
  return !msg;
}
Object.keys(rules).forEach(id => {
  const el = form.elements[id];
  el.addEventListener('blur', () => { if (el.value || el.getAttribute('aria-invalid')) check(id); });
  el.addEventListener('input', () => { if (el.getAttribute('aria-invalid') === 'true') check(id); });
  el.addEventListener('change', () => { if (el.getAttribute('aria-invalid') === 'true') check(id); });
});

form.addEventListener('submit', async e => {
  e.preventDefault();
  statusEl.textContent = '';
  const bad = Object.keys(rules).filter(id => !check(id));
  if (bad.length) { form.elements[bad[0]].focus(); return; }

  const data = Object.fromEntries(new FormData(form));
  data.course = COURSE;
  delete data.consent;

  if (data.website) { showDone('Заявка отправлена', 'Менеджер Green Train Center свяжется с вами.'); return; } // spam trap

  if (!FORM_ENDPOINT) {
    const body = [
      `Курс: ${COURSE}`, `Имя: ${data.name}`, `Почта: ${data.email}`, `Телефон: ${data.phone}`,
      data.company && `Компания: ${data.company}`, data.position && `Должность: ${data.position}`,
      `Формат: ${data.format}`, `Слушателей: ${data.seats}`, data.comment && `Комментарий: ${data.comment}`,
    ].filter(Boolean).join('\n');
    location.href = `mailto:${FORM_EMAIL}?subject=${encodeURIComponent('Заявка на курс: ' + COURSE)}&body=${encodeURIComponent(body)}`;
    showDone('Письмо с заявкой готово', 'Мы открыли вашу почтовую программу с заполненной заявкой — нажмите «Отправить» в письме. Если почта не открылась, напишите на ' + FORM_EMAIL + '.');
    return;
  }

  submitBtn.disabled = true;
  submitBtn.querySelector('span').textContent = 'Отправляем…';
  try {
    const res = await fetch(FORM_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error(res.status);
    showDone('Заявка отправлена', 'Менеджер Green Train Center свяжется с вами, чтобы согласовать даты и стоимость.');
  } catch {
    statusEl.textContent = 'Заявка не отправилась. Проверьте интернет и попробуйте ещё раз или позвоните: +992 999 60 60 60.';
  } finally {
    submitBtn.disabled = false;
    submitBtn.querySelector('span').textContent = 'Отправить заявку';
  }
});

function showDone(title, text) {
  document.getElementById('doneTitle').textContent = title;
  document.getElementById('doneText').textContent = text;
  form.hidden = true;
  done.hidden = false;
  done.focus({ preventScroll: true });
  done.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
}
document.getElementById('againBtn').addEventListener('click', () => {
  form.reset();
  form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
  form.querySelectorAll('.err').forEach(el => { el.hidden = true; });
  done.hidden = true;
  form.hidden = false;
  form.elements.name.focus();
});

/* ---------- Phone bottom bar: visible whenever the form is off screen ---------- */
const mbar = document.getElementById('mbar');
let formOnScreen = true;
const syncBar = () => mbar.classList.toggle('show', !formOnScreen && root.classList.contains('loaded'));
new IntersectionObserver(([e]) => { formOnScreen = e.isIntersecting; syncBar(); })
  .observe(document.getElementById('register'));
addEventListener('gtc-loaded', syncBar);
addEventListener('pageshow', syncBar);
