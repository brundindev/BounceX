 // --- Configuración y estado global ---
 const canvas = document.getElementById('gameCanvas');
 const ctx = canvas.getContext('2d');
 const DPR = Math.max(1, window.devicePixelRatio || 1);
 const WIDTH = canvas.width;
 const HEIGHT = canvas.height;

 // Controles UI
 const startBtn = document.getElementById('startBtn');
 const startEasy = document.getElementById('startEasy');
 const retryBtn = document.getElementById('retryBtn');
 const retryBtn2 = document.getElementById('retryBtn2');
 const muteBtn = document.getElementById('muteBtn');
 const helpBtn = document.getElementById('helpBtn');
 const shareBtn = document.getElementById('shareBtn');
 const scoreLabel = document.getElementById('score');
 const speedLabel = document.getElementById('speed');
 const bestText = document.getElementById('bestText');

 const overlay = document.getElementById('overlay');
 const startPanel = document.getElementById('startPanel');
 const gameOverPanel = document.getElementById('gameOverPanel');
 const finalScore = document.getElementById('finalScore');

 // Estado del juego
 let lastTime = 0;
 let running = false;
 let gameSpeed = 1.0; // multiplicador de velocidad
 let distance = 0; // tiempo supervivencia
 let obstacles = [];
 let gravity = 1600; // px/s^2
 let spawnTimer = 0;
 let spawnInterval = 1.2; // segundos, reducirá con el tiempo
 let difficulty = 1; // factor de dificultad (para modo fácil)

 // Jugador
 const player = {
   x: 160,
   y: HEIGHT - 140,
   radius: 28,
   vy: 0,
   grounded: false,
   color1: '#ffcb6b',
   color2: '#ff7fbf',
   wink: 0
 };

 // Parallax backgrounds (capas simples dibujadas con formas)
 const layers = [
   {speed: 0.1, stars: generateStars(60, 0.3)},
   {speed: 0.3, hills: generateHills(6, '#0b2540')},
   {speed: 0.6, clouds: generateClouds(5)},
   {speed: 1.0, ground: true}
 ];

 // Sonidos con WebAudio (sintetizador sencillo para tonos divertidos)
 const AudioCtx = window.AudioContext || window.webkitAudioContext;
 let audioCtx = null;
 let soundEnabled = true;

 function initAudio(){
   if(!audioCtx) audioCtx = new AudioCtx();
 }

 function playTone(freq, duration=0.12, type='sine', gain=0.12){
   if(!soundEnabled) return; initAudio();
   const o = audioCtx.createOscillator();
   const g = audioCtx.createGain();
   o.type = type;
   o.frequency.value = freq;
   g.gain.value = gain;
   o.connect(g); g.connect(audioCtx.destination);
   o.start();
   const now = audioCtx.currentTime;
   g.gain.setValueAtTime(g.gain.value, now);
   g.gain.exponentialRampToValueAtTime(0.001, now + duration);
   o.stop(now + duration + 0.02);
 }

 function playChord(root){
   playTone(root,0.16,'sine',0.08);
   playTone(root*1.5,0.18,'triangle',0.06);
 }

 function playBleep(){ playTone(880,0.06,'square',0.08); }
 function playJumpSound(){ playChord(440); }
 function playHitSound(){ playTone(120,0.3,'sawtooth',0.14); }
 function playCheckpoint(){ playChord(660); }

 // --- Utilidades ---
 function rand(min,max){return Math.random()*(max-min)+min}
 function clamp(v,a,b){return Math.max(a,Math.min(b,v))}

 // --- Persistencia de mejor puntuación ---
 const HKEY = 'bounceX_highscore';
 function loadBest(){ const v = localStorage.getItem(HKEY); return v?parseFloat(v):0; }
 function saveBest(val){ localStorage.setItem(HKEY, String(val)); }
 let best = loadBest(); bestText.textContent = `Mejor: ${best.toFixed(1)} s`;

 // --- Redimensionado y escala para dispositivos ---
 function resize(){
   const rect = canvas.getBoundingClientRect();
   const scale = DPR;
   canvas.width = Math.floor(rect.width * scale);
   canvas.height = Math.floor(rect.height * scale);
   ctx.setTransform(scale,0,0,scale,0,0);
 }
 window.addEventListener('resize', resize);
 // Llamar inmediatamente para fijar la escala basada en CSS
 resize();

 // --- Generadores de elementos de fondo ---
 function generateStars(count, alpha){
   const arr=[]; for(let i=0;i<count;i++) arr.push({x:Math.random()*WIDTH,y:Math.random()*HEIGHT*0.6,r:Math.random()*1.6+0.4,a:alpha*(0.6+Math.random()*0.6)}); return arr;
 }
 function generateHills(count, color){
   const hills=[]; for(let i=0;i<count;i++){ hills.push({x:i*(WIDTH/count),w:WIDTH/count*1.4,y:HEIGHT-160 + Math.random()*80, color}); } return hills;
 }
 function generateClouds(count){ const clouds=[]; for(let i=0;i<count;i++){ clouds.push({x:Math.random()*WIDTH,y:Math.random()*170+30,scale:0.8+Math.random()*0.8}); } return clouds; }

 // --- Obstáculos ---
 function spawnObstacle(){
   const h = rand(40,120);
   const w = rand(24,56);
   const y = HEIGHT - 80 - (h/2);
   const off = {x: WIDTH + 80, y: y, w, h, passed:false, color: getRandomColor()};
   obstacles.push(off);
 }

 function getRandomColor(){ const palette=['#4ADE80','#60A5FA','#A78BFA','#FDE68A','#FCA5A5','#FBCFE8']; return palette[Math.floor(Math.random()*palette.length)]; }

 // --- Dibujo del jugador (una bola con cara cartoon) ---
 function drawPlayer(p, t){
   // sombra
   ctx.save(); ctx.translate(p.x,p.y);
   ctx.beginPath(); ctx.ellipse(6, p.radius+14, p.radius*0.9, p.radius*0.4, 0, 0, Math.PI*2); ctx.fillStyle='rgba(2,6,23,0.55)'; ctx.fill();
   // cuerpo
   ctx.beginPath(); ctx.arc(0,0,p.radius,0,Math.PI*2);
   const g = ctx.createLinearGradient(-p.radius,-p.radius,p.radius,p.radius);
   g.addColorStop(0,p.color1); g.addColorStop(1,p.color2);
   ctx.fillStyle = g; ctx.fill();
   // ojos
   ctx.fillStyle='#10232b';
   const eyeY = -6; const eyeX = 8; const eyeR = 5;
   ctx.beginPath(); ctx.ellipse(-eyeX,eyeY,eyeR,eyeR,0,0,Math.PI*2); ctx.fill();
   ctx.beginPath(); ctx.ellipse(eyeX,eyeY,eyeR,eyeR,0,0,Math.PI*2); ctx.fill();
   // brillo ojo
   ctx.fillStyle='#ffffff'; ctx.beginPath(); ctx.arc(eyeX-2,eyeY-2,1.4,0,Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(-eyeX-2,eyeY-2,1.4,0,Math.PI*2); ctx.fill();
   // boca sonriente (o sorpresa al saltar)
   ctx.fillStyle='#10232b'; ctx.beginPath();
   const mouthY = 10 + Math.max(-10, Math.min(6, Math.round(p.vy/30)));
   ctx.arc(0,mouthY,8,0,Math.PI);
   ctx.fill();
   // mejillas
   ctx.fillStyle='rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.arc(-12,2,6,0,Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(12,2,6,0,Math.PI*2); ctx.fill();
   ctx.restore();
 }

 // --- Dibujo de capas parallax ---
 function drawBackground(time){
   // cielo degradado sutil
   const g = ctx.createLinearGradient(0,0,0,HEIGHT);
   g.addColorStop(0,'#071126'); g.addColorStop(1,'#081226');
   ctx.fillStyle = g; ctx.fillRect(0,0,WIDTH,HEIGHT);

   // estrellas
   layers[0].stars.forEach(s=>{
     const x = (s.x - time*layers[0].speed*20) % WIDTH; ctx.globalAlpha = s.a;
     ctx.beginPath(); ctx.arc(x, s.y, s.r, 0, Math.PI*2); ctx.fillStyle = 'white'; ctx.fill();
   }); ctx.globalAlpha = 1;

   // hills
   layers[1].hills.forEach((h,i)=>{
     const x = (h.x - time*layers[1].speed*80) % (WIDTH*1.2);
     ctx.beginPath(); ctx.moveTo(x-200,HEIGHT);
     ctx.quadraticCurveTo(x + h.w*0.2, h.y-40, x + h.w, HEIGHT);
     ctx.closePath(); ctx.fillStyle = h.color; ctx.fill();
   });

   // clouds
   layers[2].clouds.forEach(c=>{
     const x = (c.x - time*layers[2].speed*140) % (WIDTH + 200);
     drawCloud(x, c.y, c.scale);
   });

   // ground
   ctx.fillStyle = 'linear-gradient(0deg,#10232b,#0b1620)';
   ctx.fillStyle = '#0b2b3a'; ctx.fillRect(0, HEIGHT - 96, WIDTH, 96);
   // line decorative
   ctx.fillStyle = '#083243'; ctx.fillRect(0, HEIGHT - 104, WIDTH, 8);
 }

 function drawCloud(x,y,scale){
   ctx.save(); ctx.translate(x,y); ctx.scale(scale,scale);
   ctx.beginPath(); ctx.ellipse(0,0,46,28,0,0,Math.PI*2); ctx.ellipse(36,6,32,20,0,0,Math.PI*2); ctx.ellipse(-36,6,32,20,0,0,Math.PI*2);
   ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fill(); ctx.restore();
 }

 // --- Dibujo de obstáculos ---
 function drawObstacles(time){
   obstacles.forEach(o=>{
     ctx.save(); ctx.translate(o.x, o.y);
     ctx.fillStyle = o.color;
     // dibujar bloque con esquinas redondeadas y ojos (cartoon)
     roundRect(ctx, -o.w/2, -o.h/2, o.w, o.h, 10);
     ctx.fillStyle = o.color; ctx.fill();
     // ojos
     ctx.fillStyle = '#07222b'; ctx.beginPath(); ctx.arc(-o.w*0.18, -10, 6,0,Math.PI*2); ctx.arc(o.w*0.18, -10,6,0,Math.PI*2); ctx.fill();
     ctx.restore();
   });
 }

 function roundRect(ctx,x,y,w,h,r){ ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }

 // --- Física y actualización ---
 function update(dt, t){
   // velocidad progresa con el tiempo
   const targetSpeed = 1 + (t/20); // aumenta lentamente
   gameSpeed = lerp(gameSpeed, targetSpeed, 0.002);
   speedLabel.textContent = `Vel: ${gameSpeed.toFixed(2)}x`;

   // player física
   player.vy += gravity * dt;
   player.y += player.vy * dt;
   if(player.y >= HEIGHT - 140){ player.y = HEIGHT - 140; player.vy = 0; player.grounded = true; }
   else player.grounded = false;

   // spawn obstacles según intervalo reducido por velocidad
   spawnTimer += dt * gameSpeed;
   if(spawnTimer > spawnInterval / Math.sqrt(gameSpeed) * difficulty){ spawnTimer = 0; spawnObstacle(); }

   // actualizar obstáculos
   for(let i=obstacles.length-1;i>=0;i--){
     const o = obstacles[i];
     o.x -= 420 * dt * gameSpeed; // velocidad base
     // colisión AABB con la bola
     const px = player.x, py = player.y;
     const ox = o.x, oy = o.y, hw = o.w/2, hh = o.h/2;
     if(px + player.radius*0.6 > ox - hw && px - player.radius*0.6 < ox + hw && py + player.radius*0.2 > oy - hh && py - player.radius*0.8 < oy + hh){
       // impacto
       onGameOver(); return;
     }
     if(o.x < -120) obstacles.splice(i,1);
     else {
       // marcar pasado para puntuar
       if(!o.passed && o.x + o.w/2 < player.x - 20){ o.passed = true; distance += 1.0; playCheckpoint(); }
     }
   }

   // incrementar puntuación por tiempo real (segundos)
   distance += dt * gameSpeed * 0.6; // pequeña tasa adicional
   scoreLabel.textContent = `Puntuación: ${Math.floor(distance)}`;
 }

 function lerp(a,b,t){return a+(b-a)*t}

 // --- Eventos de control ---
 function jump(){ if(!running) return; if(player.grounded || player.vy> -80){ player.vy = -720; player.grounded=false; playJumpSound(); player.wink = 10; } }
 function tapToStart(){ if(!running){ startGame(); } else { jump(); } }

 document.addEventListener('keydown', (e)=>{ if(e.code === 'Space') { e.preventDefault(); if(!running){ startGame(); } else { jump(); } } });
 canvas.addEventListener('pointerdown', (e)=>{ e.preventDefault(); if(!running) startGame(); else jump(); });

 // botones UI
 startBtn.addEventListener('click', ()=>startGame());
 startEasy.addEventListener('click', ()=>startGame(true));
 retryBtn.addEventListener('click', ()=>resetGame());
 retryBtn2.addEventListener('click', ()=>resetGame());
 helpBtn.addEventListener('click', ()=>{ alert('Controles:\n- Barra espaciadora / Clic / Toque: Saltar\nObjetivo: Evitar obstáculos y sobrevivir el mayor tiempo posible.'); });

 muteBtn.addEventListener('click', ()=>{ soundEnabled = !soundEnabled; muteBtn.textContent = soundEnabled? '🔊 Sonidos ON' : '🔇 Sonidos OFF'; if(soundEnabled) initAudio(); });
 shareBtn.addEventListener('click', ()=>{ navigator.clipboard && navigator.clipboard.writeText(`BounceX — puntuación: ${Math.floor(distance)} pts`).then(()=> alert('Puntuación copiada al portapapeles.')); });

 // --- Inicio / reinicio ---
 function startGame(easy=false){
   difficulty = easy? 1.35 : 1.0; // menor spawn en modo fácil
   running = true;
   overlay.style.pointerEvents='none';
   startPanel.style.display='none';
   gameOverPanel.style.display='none';
   obstacles = [];
   distance = 0; gameSpeed = 1; spawnTimer = 0; spawnInterval = 1.2;
   player.y = HEIGHT - 140; player.vy = 0; player.grounded = true;
   lastTime = performance.now();
   requestAnimationFrame(loop);
   playBleep();
 }

 function resetGame(){
   startPanel.style.display='flex'; gameOverPanel.style.display='none'; overlay.style.pointerEvents='auto'; running=false; playBleep();
 }

 function onGameOver(){
   running = false; playHitSound(); overlay.style.pointerEvents='auto'; gameOverPanel.style.display='flex'; startPanel.style.display='none'; finalScore.textContent = `Puntuación final: ${Math.floor(distance)} puntos`;
   if(distance > best){ best = distance; saveBest(best); bestText.textContent = `Mejor: ${best.toFixed(1)} s`; }
 }

 // --- Bucle de juego principal ---
 function loop(now){
   const dt = Math.min(0.033, (now - lastTime)/1000);
   lastTime = now;
   // actualizar
   update(dt, now/1000);
   // dibujar
   render(now/1000);
   if(running) requestAnimationFrame(loop);
 }

 function render(time){
   // fondo parallax
   drawBackground(time);
   // dibujar obstáculos
   drawObstacles(time);
   // dibujar jugador
   drawPlayer(player, time);

   // HUD adicional: objetivos visuales
   // dibujar efecto de tierra al tocar suelo
   if(player.grounded){ ctx.fillStyle='rgba(255,255,255,0.02)'; ctx.fillRect(0, HEIGHT-96, WIDTH, 48); }
 }

 // --- Inicialización visual y animaciones suaves cuando no está corriendo ---
 let idleTime=0;
 function idleLoop(now){
   idleTime = now/1000;
   // animación ligera del jugador en pantalla de inicio
   ctx.clearRect(0,0,WIDTH,HEIGHT);
   drawBackground(idleTime);
   // flotación
   player.y = HEIGHT - 140 + Math.sin(idleTime*2.2)*8;
   drawObstacles(idleTime);
   drawPlayer(player,idleTime);
   requestAnimationFrame(idleLoop);
 }
 requestAnimationFrame(idleLoop);

 // --- Inicialización adicional ---
 // Asegurar que botones secundarios dentro del overlay se muestren correctamente
 resetGame();

 // Pequena utilidad: permitir tocar para pausar/reanudar si está corriendo
 document.addEventListener('visibilitychange', ()=>{ if(document.hidden && running){ running=false; } });

 // --- Ajustes estéticos en tiempo de ejecución (audible) ---
 // Mostrar mejor puntuación en inicio
 bestText.textContent = `Mejor: ${best.toFixed(1)} s`;