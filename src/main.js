import './styles.css';
import { MemoryExperience } from './experience/MemoryExperience.js';
import { memories, allTags, createMemoryImage } from './data/memories.js';

const app = document.querySelector('#app');
const sceneContainer = document.querySelector('#scene');
const preloader = document.querySelector('#preloader');
const progressBar = document.querySelector('#progress-bar');
const progressLabel = document.querySelector('#progress-label');
const tutorial = document.querySelector('#tutorial');
const fadeNumber = document.querySelector('#fade-number');
const searchPanel = document.querySelector('#search-panel');
const detailPanel = document.querySelector('#detail-panel');
const addPanel = document.querySelector('#add-panel');
const infoPanel = document.querySelector('#info-panel');
const cursor = document.querySelector('#cursor');
const toast = document.querySelector('#toast');

let experience;
let activeOverlay = null;
let selectedMemory = null;
let tutorialTimer = null;
let tutorialIndex = 0;
let addStep = 0;
let uploadImageUrl = '';
let toastTimer = null;
let integrity = 0.87;

function setProgress(value) {
  const rounded = Math.round(Math.max(0, Math.min(100, value)));
  progressBar.style.width = `${rounded}%`;
  progressLabel.textContent = `${rounded}%`;
}

function setIntegrity(value) {
  integrity = Math.max(0.1, Math.min(1, value));
  const fade = Math.round((1 - integrity) * 100);
  app.style.setProperty('--integrity', `${Math.round(integrity * 100)}%`);
  fadeNumber.textContent = String(fade).padStart(2, '0');
  experience?.setIntegrity(integrity);
}

function showToast(message) {
  window.clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add('is-visible');
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2600);
}

function setCursorHover(hovered) {
  cursor.classList.toggle('is-hover', Boolean(hovered));
}

function showOverlay(panel, name) {
  if (activeOverlay && activeOverlay !== panel) hideOverlay(activeOverlay, false);
  panel.inert = false;
  panel.classList.add('is-visible');
  panel.setAttribute('aria-hidden', 'false');
  activeOverlay = panel;
  app.dataset.overlay = name;
  experience?.disableExplore();
}

function hideOverlay(panel, restoreExplore = true) {
  panel.inert = true;
  panel.classList.remove('is-visible');
  panel.setAttribute('aria-hidden', 'true');
  if (activeOverlay === panel) activeOverlay = null;
  delete app.dataset.overlay;
  if (restoreExplore) experience?.enableExplore();
}

function openSearch(query = '') {
  showOverlay(searchPanel, 'search');
  const input = document.querySelector('#search-input');
  input.value = query;
  document.querySelector('#search-status').textContent = '';
  window.setTimeout(() => input.focus(), 450);
}

function closeSearch() {
  hideOverlay(searchPanel);
}

function matchesQuery(memory, rawQuery) {
  const query = rawQuery.trim().toLocaleLowerCase();
  if (!query) return true;
  return [memory.title, memory.text, memory.author, memory.date, ...memory.tags]
    .join(' ')
    .toLocaleLowerCase()
    .includes(query);
}

function runSearch(query) {
  const results = memories.filter((memory) => matchesQuery(memory, query));
  document.querySelector('#search-status').textContent = results.length
    ? `找到 ${results.length} 段仍在发光的记忆`
    : `没有找到关于“${query}”的记忆`;
  if (!results.length) return;
  window.setTimeout(() => {
    hideOverlay(searchPanel, false);
    experience.showSearchResults(results);
    showToast(`${results.length} 段记忆从远处浮现`);
  }, 420);
}

function populateDetail(memory) {
  document.querySelector('#detail-image').src = memory.image;
  document.querySelector('#detail-image').alt = memory.title;
  document.querySelector('#detail-text').textContent = memory.text;
  document.querySelector('#detail-author').textContent = `— ${memory.author}`;
  document.querySelector('#detail-date').textContent = memory.date;
  const tags = document.querySelector('#detail-tags');
  tags.replaceChildren(...memory.tags.map((tag) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `# ${tag}`;
    button.addEventListener('click', () => {
      closeDetail(() => openSearch(tag));
    });
    return button;
  }));
}

function openMemory(memory) {
  if (activeOverlay || app.classList.contains('is-intro')) return;
  selectedMemory = memory;
  experience.focusMemory(memory, () => {
    populateDetail(memory);
    showOverlay(detailPanel, 'detail');
  });
}

function closeDetail(afterRestore) {
  if (!selectedMemory) {
    hideOverlay(detailPanel);
    afterRestore?.();
    return;
  }
  hideOverlay(detailPanel, false);
  selectedMemory = null;
  window.setTimeout(() => {
    experience.restoreFromMemory(afterRestore);
  }, 280);
}

function updateTutorial(index) {
  tutorialIndex = index;
  document.querySelectorAll('.tutorial-page').forEach((page, pageIndex) => {
    page.classList.toggle('is-visible', pageIndex === tutorialIndex);
  });
}

function completeTutorial() {
  window.clearInterval(tutorialTimer);
  tutorialTimer = null;
  app.classList.remove('is-intro');
  experience.enableExplore();
}

function startTutorial() {
  app.classList.add('is-intro');
  updateTutorial(0);
  tutorialTimer = window.setInterval(() => {
    if (tutorialIndex >= 2) {
      completeTutorial();
    } else {
      updateTutorial(tutorialIndex + 1);
    }
  }, 2600);
}

function setAddStep(step) {
  addStep = Math.max(0, Math.min(2, step));
  document.querySelectorAll('.memory-step').forEach((element, index) => {
    element.classList.toggle('is-active', index === addStep);
  });
  document.querySelectorAll('.step-dots i').forEach((dot, index) => {
    dot.classList.toggle('is-active', index === addStep);
  });
  const back = document.querySelector('#step-back');
  const next = document.querySelector('#step-next');
  back.classList.toggle('is-hidden', addStep === 0);
  next.textContent = addStep === 0 ? '继续 →' : addStep === 1 ? '确认这段记忆 →' : '让它留下 →';
}

function openAdd() {
  experience.clearSearchResults();
  showOverlay(addPanel, 'add');
  document.querySelector('#memory-form').reset();
  document.querySelector('#upload-preview').classList.remove('has-image');
  document.querySelector('#upload-preview').style.backgroundImage = '';
  uploadImageUrl = '';
  setAddStep(0);
}

function closeAdd() {
  hideOverlay(addPanel);
  if (uploadImageUrl.startsWith('blob:')) URL.revokeObjectURL(uploadImageUrl);
  uploadImageUrl = '';
}

async function submitMemory() {
  const text = document.querySelector('#memory-text').value.trim();
  const author = document.querySelector('#memory-author').value.trim();
  const tagInput = document.querySelector('#memory-tags').value;
  const tags = tagInput.split(/[，,]/).map((tag) => tag.trim()).filter(Boolean).slice(0, 5);
  const memory = {
    id: `memory-local-${Date.now()}`,
    title: text.slice(0, 14) || '新留下的记忆',
    text,
    author,
    tags: tags.length ? tags : ['此刻'],
    date: new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date()),
    image: uploadImageUrl || createMemoryImage(memories.length + 4, text.slice(0, 14)),
  };
  await experience.addMemory(memory);
  setIntegrity(Math.min(0.97, integrity + 0.025));
  closeAdd();
  showToast('你的记忆已经成为远处的一点微光');
}

function nextAddStep() {
  if (addStep === 0) {
    setAddStep(1);
    window.setTimeout(() => document.querySelector('#memory-text').focus(), 450);
    return;
  }
  if (addStep === 1) {
    const text = document.querySelector('#memory-text').value.trim();
    const author = document.querySelector('#memory-author').value.trim();
    if (!text || !author) {
      showToast('请写下记忆，并留下你的名字');
      return;
    }
    setAddStep(2);
    return;
  }
  submitMemory().catch(() => showToast('这段记忆暂时没能留下，请再试一次'));
}

function openInfo(type) {
  const showCredits = type === 'credits';
  document.querySelector('#about-content').hidden = showCredits;
  document.querySelector('#credits-content').hidden = !showCredits;
  showOverlay(infoPanel, 'info');
}

class AmbientSound {
  constructor(button) {
    this.button = button;
    this.context = null;
    this.enabled = false;
  }

  async toggle() {
    if (!this.context) this.create();
    if (this.context.state === 'suspended') await this.context.resume();
    this.enabled = !this.enabled;
    this.master.gain.cancelScheduledValues(this.context.currentTime);
    this.master.gain.linearRampToValueAtTime(this.enabled ? 0.018 : 0, this.context.currentTime + 0.6);
    this.button.classList.toggle('is-on', this.enabled);
    this.button.setAttribute('aria-label', this.enabled ? '关闭声音' : '开启声音');
  }

  create() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = 0;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 330;
    filter.Q.value = 0.8;
    [47, 71, 94].forEach((frequency, index) => {
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = index === 1 ? 'triangle' : 'sine';
      oscillator.frequency.value = frequency;
      oscillator.detune.value = index * 3 - 2;
      gain.gain.value = index === 0 ? 0.7 : 0.18;
      oscillator.connect(gain).connect(filter);
      oscillator.start();
    });
    filter.connect(this.master).connect(this.context.destination);
  }
}

function setupUI() {
  document.querySelector('#map-button').addEventListener('click', () => {
    experience.clearSearchResults();
    experience.randomJump();
    showToast('正在前往另一片记忆');
  });
  document.querySelector('#search-button').addEventListener('click', () => openSearch());
  document.querySelector('#add-button').addEventListener('click', openAdd);
  document.querySelector('#skip-tutorial').addEventListener('click', completeTutorial);

  document.querySelector('#search-form').addEventListener('submit', (event) => {
    event.preventDefault();
    runSearch(document.querySelector('#search-input').value);
  });
  const hints = document.querySelector('#search-hints');
  hints.replaceChildren(...allTags.slice(0, 8).map((tag) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = tag;
    button.addEventListener('click', () => {
      document.querySelector('#search-input').value = tag;
      runSearch(tag);
    });
    return button;
  }));

  document.querySelector('#memory-image').addEventListener('change', (event) => {
    const [file] = event.target.files;
    if (!file) return;
    if (uploadImageUrl.startsWith('blob:')) URL.revokeObjectURL(uploadImageUrl);
    uploadImageUrl = URL.createObjectURL(file);
    const preview = document.querySelector('#upload-preview');
    preview.style.backgroundImage = `url("${uploadImageUrl}")`;
    preview.classList.add('has-image');
    showToast('照片已经准备好了');
  });
  document.querySelector('#step-back').addEventListener('click', () => setAddStep(addStep - 1));
  document.querySelector('#step-next').addEventListener('click', nextAddStep);

  document.querySelectorAll('[data-close]').forEach((button) => {
    button.addEventListener('click', () => {
      const type = button.dataset.close;
      if (type === 'search') closeSearch();
      if (type === 'detail') closeDetail();
      if (type === 'add') closeAdd();
      if (type === 'info') hideOverlay(infoPanel);
    });
  });
  document.querySelectorAll('[data-info]').forEach((button) => {
    button.addEventListener('click', () => openInfo(button.dataset.info));
  });

  const sound = new AmbientSound(document.querySelector('#sound-button'));
  document.querySelector('#sound-button').addEventListener('click', () => sound.toggle());
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (detailPanel.classList.contains('is-visible')) closeDetail();
    else if (searchPanel.classList.contains('is-visible')) closeSearch();
    else if (addPanel.classList.contains('is-visible')) closeAdd();
    else if (infoPanel.classList.contains('is-visible')) hideOverlay(infoPanel);
    else experience.clearSearchResults();
  });

  window.addEventListener('pointermove', (event) => {
    cursor.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`;
  });
  window.addEventListener('pointerdown', () => cursor.classList.add('is-down'));
  window.addEventListener('pointerup', () => cursor.classList.remove('is-down'));
}

async function boot() {
  setupUI();
  setProgress(8);
  try {
    experience = new MemoryExperience(sceneContainer, memories, {
      onProgress: (ratio) => setProgress(15 + ratio * 75),
      onHover: setCursorHover,
      onSelect: openMemory,
      onDragState: (dragging) => cursor.classList.toggle('is-down', dragging),
      onFirstZoom: () => {
        if (app.classList.contains('is-intro') && tutorialIndex >= 1) completeTutorial();
      },
    });
    setIntegrity(integrity);
    await experience.ready;
    setProgress(100);
    const minimumIntroTime = new Promise((resolve) => window.setTimeout(resolve, 2800));
    await minimumIntroTime;
    preloader.classList.add('is-complete');
    app.classList.remove('is-loading');
    window.setTimeout(startTutorial, 800);
  } catch (error) {
    console.error(error);
    preloader.classList.add('is-complete');
    document.querySelector('#fallback').hidden = false;
    app.classList.remove('is-loading');
  }
}

boot();
