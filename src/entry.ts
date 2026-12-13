import './style.css';
import { typeProof, readGift } from './film/proof';
const { gift, forceWebGL } = readGift();
async function start() {
  const { launchFilm } = await import('./film/runtime');
  await launchFilm(gift, forceWebGL);
}
void start().catch(async (error) => {
  console.error('未能启动三维演出，切换到信笺', error);
  document.body.classList.add('paper');
  const proof = document.querySelector<HTMLElement>('#proof')!;
  document.getElementById('status')!.hidden = true;
  proof.setAttribute('aria-hidden', 'false');
  proof.querySelector('h2')!.textContent = '致 ' + gift.to;
  proof.querySelector('p')!.textContent = gift.msg;
  proof.querySelector('footer')!.textContent = '—— ' + gift.from;
  const retry = document.createElement('button');
  retry.innerText = '重新打开动画';
  retry.onclick = () => location.reload();
  document.body.append(retry);
  await typeProof(gift.letterFont, gift.letterColor, false, gift).catch(() => {});
});
