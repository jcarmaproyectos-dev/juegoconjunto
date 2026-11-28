const arena = document.querySelector('#arena');
const star = document.querySelector('#star');
const message = document.querySelector('#message');
const messageText = document.querySelector('#message-text');
const start = document.querySelector('#start');
const scoreDisplay = document.querySelector('#score');
const timeDisplay = document.querySelector('#time');
let score = 0;
let deadline = 0;
let timer;

function moveStar() {
  const maxX = Math.max(0, arena.clientWidth - star.offsetWidth);
  const maxY = Math.max(0, arena.clientHeight - star.offsetHeight);
  star.style.left = `${Math.random() * maxX}px`;
  star.style.top = `${Math.random() * maxY}px`;
}

function updateTime() {
  const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  timeDisplay.textContent = remaining;
  if (remaining === 0) {
    clearInterval(timer);
    star.hidden = true;
    messageText.textContent = `¡Has recogido ${score} estrellas!`;
    start.textContent = 'Jugar de nuevo';
    message.hidden = false;
    start.focus();
  }
}

start.addEventListener('click', () => {
  score = 0;
  scoreDisplay.textContent = score;
  timeDisplay.textContent = 30;
  deadline = Date.now() + 30000;
  message.hidden = true;
  star.hidden = false;
  moveStar();
  star.focus();
  timer = setInterval(updateTime, 100);
});

star.addEventListener('click', () => {
  if (Date.now() >= deadline) { updateTime(); return; }
  scoreDisplay.textContent = ++score;
  moveStar();
});
window.addEventListener('resize', () => { if (!star.hidden) moveStar(); });
