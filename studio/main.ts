import './style.css';
import '../src/film/proof.css';
import { MusicBoxSynth } from '../src/audio/musicBoxSynth';
import { DEFAULT_SONG_ID, isValidSongId, SONG_OPTIONS, type SongId } from '../src/core/giftCodec';
import { DEFAULT_WORLD, WORLDS, isWorld, type World } from '../src/core/world';

import {
  DEFAULT_LETTER_COLOR,
  DEFAULT_LETTER_FONT,
  ensureLetterFontLoaded,
  getLetterColorOption,
  getLetterFontOption,
  isValidLetterColorId,
  isValidLetterFontId,
  LETTER_COLOR_OPTIONS,
  LETTER_FONT_OPTIONS,
  type LetterColorId,
  type LetterFontId,
} from '../src/core/letterStyle';
import {
  DEFAULT_GIFT_FROM,
  DEFAULT_GIFT_MSG,
  DEFAULT_GIFT_TO,
  GIFT_TEXT_LIMITS,
  sanitizeGiftText,
} from '../src/types';
import { createSignedGiftLink } from './giftLink';

const cover = document.querySelector<HTMLImageElement>('#view')!;
const dialog = document.querySelector<HTMLDialogElement>('dialog')!;
const frame = document.querySelector<HTMLElement>('.frame')!;
const previewArea = frame.parentElement!;
document.querySelector('#expand')!.addEventListener('click', () => {
  dialog.append(frame);
  dialog.showModal();
});
dialog.onclick = () => dialog.close();
dialog.onclose = () => previewArea.insertBefore(frame, previewArea.querySelector('.address'));
const form = document.querySelector<HTMLFormElement>('#gift-form')!;
const page = document.querySelector<HTMLInputElement>('#page')!;
const publicAddress = document.querySelector<HTMLButtonElement>('#public-address')!;
const localAddress = document.querySelector<HTMLButtonElement>('#local-address')!;
const recipient = document.querySelector<HTMLInputElement>('#recipient')!;
const message = document.querySelector<HTMLTextAreaElement>('#message')!;
const messageCount = document.querySelector<HTMLElement>('#message-count');
const sender = document.querySelector<HTMLInputElement>('#sender')!;
const songSelect = document.querySelector<HTMLSelectElement>('#song')!;
const auditionBtn = document.querySelector<HTMLButtonElement>('#audition')!;
const worldOptions = document.querySelector<HTMLElement>('#world-options')!;
const fontOptions = document.querySelector<HTMLElement>('#font-options')!;
const colorOptions = document.querySelector<HTMLElement>('#color-options')!;
const previewLetter = document.querySelector<HTMLElement>('.preview-letter')!;
const title = document.querySelector<HTMLElement>('#preview-title')!;
const blessing = document.querySelector<HTMLElement>('#preview-message')!;
const signature = document.querySelector<HTMLElement>('#preview-sender')!;
const delivery = document.querySelector<HTMLElement>('#delivery')!;
const link = document.querySelector<HTMLInputElement>('#link')!;
const open = document.querySelector<HTMLAnchorElement>('#open')!;
const result = document.querySelector<HTMLElement>('#result')!;

for (const opt of SONG_OPTIONS) {
  const option = document.createElement('option');
  option.value = opt.id;
  option.textContent = opt.label;
  songSelect.append(option);
}
songSelect.value = 'silent-night';

const selectedSong = (): SongId => (isValidSongId(songSelect.value) ? songSelect.value : DEFAULT_SONG_ID);

for (const theme of WORLDS) {
  const card = document.createElement('label');
  card.className = 'world-option';

  const img = document.createElement('img');
  img.src = '/stills/letter-' + theme.id + '.jpg';
  img.alt = '';
  img.loading = 'eager';

  const row = document.createElement('span');
  row.className = 'world-choice';

  const radio = document.createElement('input');
  radio.type = 'radio';
  radio.name = 'world';
  radio.value = theme.id;
  radio.checked = theme.id === DEFAULT_WORLD;

  const text = document.createElement('span');
  text.textContent = theme.label;

  const hint = document.createElement('small');
  hint.className = 'world-hint';
  hint.textContent = theme.hint;

  row.append(radio, text);
  card.append(img, row, hint);
  worldOptions.append(card);
}

const selectedWorld = (): World => {
  const checked = form.querySelector<HTMLInputElement>('input[name="world"]:checked');
  return checked && isWorld(checked.value) ? checked.value : DEFAULT_WORLD;
};

for (const font of LETTER_FONT_OPTIONS) {
  const card = document.createElement('label');
  card.className = 'font-option';

  const top = document.createElement('span');
  top.className = 'font-option-top';

  const radio = document.createElement('input');
  radio.type = 'radio';
  radio.name = 'letterFont';
  radio.value = font.id;
  radio.checked = font.id === DEFAULT_LETTER_FONT;

  const name = document.createElement('span');
  name.className = 'font-option-name';
  name.textContent = font.name;

  top.append(radio, name);
  card.title = font.enFontName + ' · ' + font.zhFontName;
  card.append(top);
  fontOptions.append(card);
}

for (const col of LETTER_COLOR_OPTIONS) {
  const pill = document.createElement('label');
  pill.className = 'color-option';

  const radio = document.createElement('input');
  radio.type = 'radio';
  radio.name = 'letterColor';
  radio.value = col.id;
  radio.checked = col.id === DEFAULT_LETTER_COLOR;

  const dot = document.createElement('span');
  dot.className = 'color-swatch';
  dot.style.background = col.swatchHex;
  dot.style.boxShadow = `0 0 8px ${col.glow}`;

  const text = document.createElement('span');
  text.textContent = col.name;

  pill.append(radio, dot, text);
  colorOptions.append(pill);
}

const selectedLetterFont = (): LetterFontId => {
  const checked = form.querySelector<HTMLInputElement>('input[name="letterFont"]:checked');
  return checked && isValidLetterFontId(checked.value) ? checked.value : DEFAULT_LETTER_FONT;
};

const selectedLetterColor = (): LetterColorId => {
  const checked = form.querySelector<HTMLInputElement>('input[name="letterColor"]:checked');
  return checked && isValidLetterColorId(checked.value) ? checked.value : DEFAULT_LETTER_COLOR;
};

let auditionCtx: AudioContext | null = null;
let auditionSynth: MusicBoxSynth | null = null;
let auditionPlaying = false;

const syncAuditionButton = () => {
  auditionBtn.textContent = auditionPlaying ? '停止' : '试听';
};

const stopAudition = () => {
  auditionSynth?.stop();
  auditionPlaying = false;
  syncAuditionButton();
};

auditionBtn.addEventListener('click', () => {
  if (auditionPlaying) {
    stopAudition();
    return;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!auditionCtx) {
    auditionCtx = new AudioCtx();
  }
  if (auditionCtx.state === 'suspended') {
    void auditionCtx.resume();
  }
  if (!auditionSynth) {
    auditionSynth = new MusicBoxSynth(auditionCtx, auditionCtx.destination, selectedSong());
  } else {
    auditionSynth.setSong(selectedSong());
  }
  auditionSynth.start();
  auditionPlaying = true;
  syncAuditionButton();
});

songSelect.addEventListener('change', () => {
  if (auditionPlaying && auditionSynth) {
    auditionSynth.setSong(selectedSong());
  }
});

window.addEventListener('pagehide', () => {
  stopAudition();
  auditionSynth?.dispose();
  void auditionCtx?.close();
});

message.value = DEFAULT_GIFT_MSG;
const draft = () => ({
  to: sanitizeGiftText(recipient.value, GIFT_TEXT_LIMITS.to),
  msg: sanitizeGiftText(message.value, GIFT_TEXT_LIMITS.msg) || DEFAULT_GIFT_MSG,
  from: sanitizeGiftText(sender.value, GIFT_TEXT_LIMITS.from),
  song: selectedSong(),
  world: selectedWorld(),
  letterFont: selectedLetterFont(),
  letterColor: selectedLetterColor(),
});
const updatePreview = () => {
  const gift = draft();
  const fontOpt = getLetterFontOption(gift.letterFont);
  const colorOpt = getLetterColorOption(gift.letterColor);
  void ensureLetterFontLoaded(gift.letterFont, '/');
  previewLetter.dataset.letterFont = gift.letterFont;
  previewLetter.dataset.letterColor = gift.letterColor;
  cover.src = '/stills/letter-' + gift.world + '.jpg';
  previewLetter.style.fontFamily =
    gift.letterFont === 'luxury' ? '"Letter Serif Hui", ' + fontOpt.fontFamily : fontOpt.fontFamily;
  previewLetter.style.setProperty('--letter-title', colorOpt.titleHex);
  previewLetter.style.setProperty('--letter-body', colorOpt.bodyHex);
  previewLetter.style.setProperty('--letter-sig', colorOpt.sigHex);
  previewLetter.style.setProperty('--letter-glow', colorOpt.glow);
  previewLetter.style.setProperty('--letter-glow-soft', colorOpt.glowSoft);
  title.textContent = `致 ${gift.to || DEFAULT_GIFT_TO}`;
  blessing.textContent = gift.msg;
  signature.textContent = `—— ${gift.from || DEFAULT_GIFT_FROM}`;
  if (messageCount) {
    messageCount.textContent = `${Array.from(message.value).length}/${GIFT_TEXT_LIMITS.msg}`;
  }
};
updatePreview();

let draftRevision = 0;
const invalidateLink = (): void => {
  draftRevision++;
  delivery.hidden = true;
  link.value = '';
  open.removeAttribute('href');
  result.textContent = '';
};

form.addEventListener('input', () => {
  for (const [field, limit] of [
    [recipient, GIFT_TEXT_LIMITS.to],
    [message, GIFT_TEXT_LIMITS.msg],
    [sender, GIFT_TEXT_LIMITS.from],
  ] as const) {
    const characters = Array.from(field.value);
    if (characters.length > limit) field.value = characters.slice(0, limit).join('');
  }
  updatePreview();
  invalidateLink();
});

form.addEventListener('change', () => {
  updatePreview();
  invalidateLink();
});

for (const [button, address] of [
  [publicAddress, publicAddress.value],
  [localAddress, localAddress.value],
] as const) {
  const syncSelection = () => button.setAttribute('aria-pressed', String(page.value.trim() === address));
  page.addEventListener('input', syncSelection);
  button.addEventListener('click', () => {
    if (page.value === address) return;
    page.value = address;
    page.dispatchEvent(new Event('input', { bubbles: true }));
  });
  syncSelection();
}

function describeSite() {
  const local = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/i.test(page.value.trim());
  document.getElementById('address-help')!.textContent = local
    ? '仅供本机预览。发送给朋友前，请切到正式站点重新签发。'
    : page.value.trim().startsWith('http:')
      ? '公网 HTTP 无法使用摄像头比心，仍可轻点召唤。建议部署 HTTPS。'
      : '请确认域名与签名收礼服务配置一致。';
}
page.addEventListener('input', describeSite);
describeSite();
const feedback = (url: URL, copied: boolean) => {
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  const action = copied ? '已复制。' : '专属链接已签发。';
  result.textContent = local ? `${action}当前链接用于本机预览。发送前请切回正式站点并重新生成。` : action;
};

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  stopAudition();
  const revision = ++draftRevision;
  delivery.hidden = true;
  result.textContent = '正在签发专属链接…';
  try {
    const target = new URL(page.value.trim());
    if (target.search || target.hash) throw new Error('请填写站点首页地址，去掉已有参数。');
    const url = await createSignedGiftLink(target, draft());
    if (revision !== draftRevision) return;
    link.value = url.href;
    open.href = url.href;
    delivery.hidden = false;
    feedback(url, false);
    delivery.scrollIntoView({ block: 'nearest' });
  } catch (error) {
    if (revision !== draftRevision) return;
    result.textContent = error instanceof Error ? error.message : '请检查收礼页地址和姓名。';
  }
});

document.querySelector('#copy')!.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(link.value);
    feedback(new URL(link.value), true);
  } catch {
    link.focus();
    link.select();
    result.textContent = '链接已选中，可手动复制。';
  }
});
