
(function(){
  var coverPoints = [
    {x:150, y:150}, {x:400, y:110}, {x:650, y:150},
    {x:150, y:390}, {x:480, y:340}, {x:750, y:390},
    {x:300, y:270}, {x:600, y:270}
  ];
  var soldiers = [];
  var enemies = [];
  var bullets = [];
  var phase = 'setup';
  var wave = 1;
  var spawnQueue = [];
  var spawnTimer = 0;
  var spawnInterval = 1.2;
  var dragSoldier = null;
  var dragOffset = {x:0,y:0};

  function dist(a,b){ var dx=a.x-b.x, dy=a.y-b.y; return Math.sqrt(dx*dx+dy*dy); }

  function createSoldier(index){
    var cover = coverPoints[index % coverPoints.length];
    return { x: cover.x, y: cover.y, hp: 100, maxHp: 100, fireCooldown: 0, alive: true, color: '#7A8B5A', radius: 16 };
  }

  function createEnemy(type){
    var e = { type: type, x:0, y:0, hp:0, maxHp:0, speed:0, damage:0, fireCooldown:0, fireRate:0, alive:true, radius: 18, color:'' };
    if(type==='infantry'){ e.hp=40; e.speed=60; e.damage=8; e.fireRate=1.2; e.radius=14; e.color='#B85C38'; }
    else if(type==='runner'){ e.hp=25; e.speed=120; e.damage=6; e.fireRate=1.5; e.radius=12; e.color='#D14D4D'; }
    else if(type==='heavy'){ e.hp=100; e.speed=30; e.damage=18; e.fireRate=2.0; e.radius=20; e.color='#6B7280'; }
    var side = Math.floor(Game.util.rand(0,4));
    if(side===0){ e.x = Game.util.rand(0,960); e.y = -30; }
    else if(side===1){ e.x = 990; e.y = Game.util.rand(0,540); }
    else if(side===2){ e.x = Game.util.rand(0,960); e.y = 570; }
    else { e.x = -30; e.y = Game.util.rand(0,540); }
    e.maxHp = e.hp;
    return e;
  }

  function initGame(){
    soldiers = [];
    enemies = [];
    bullets = [];
    spawnQueue = [];
    phase = 'setup';
    wave = 1;
    spawnTimer = 0;
    dragSoldier = null;
    for(var i=0;i<3;i++) soldiers.push(createSoldier(i));
  }

  function findNearestEnemy(s){
    var best=null, bestDist=Infinity;
    for(var i=0;i<enemies.length;i++){ if(!enemies[i].alive) continue; var d=dist(s,enemies[i]); if(d<bestDist){bestDist=d;best=enemies[i];} }
    return best;
  }

  function findNearestSoldier(e){
    var best=null, bestDist=Infinity;
    for(var i=0;i<soldiers.length;i++){ if(!soldiers[i].alive) continue; var d=dist(e,soldiers[i]); if(d<bestDist){bestDist=d;best=soldiers[i];} }
    return best;
  }

  function isInCover(s, ignore){
    for(var i=0;i<coverPoints.length;i++){
      if(ignore && coverPoints[i]===ignore) continue;
      if(dist(s, coverPoints[i]) < 30) return true;
    }
    return false;
  }

  function startWave(){
    phase = 'combat';
    spawnQueue = [];
    var counts = { infantry: 2+wave, runner: Math.max(0, wave-1), heavy: Math.max(0, Math.floor(wave/2)) };
    if(wave>=5){ counts.infantry=8; counts.runner=4; counts.heavy=3; }
    for(var type in counts){ for(var i=0;i<counts[type];i++) spawnQueue.push(type); }
    Game.audio.play('power');
    spawnTimer = 0.8;
  }

  function fireBullet(shooter, target, owner){
    var angle = Math.atan2(target.y - shooter.y, target.x - shooter.x);
    var speed = owner === 'soldier' ? 380 : 260;
    var damage = owner === 'soldier' ? 12 : shooter.damage;
    bullets.push({
      x: shooter.x, y: shooter.y,
      vx: Math.cos(angle)*speed, vy: Math.sin(angle)*speed,
      damage: damage, owner: owner, radius: owner==='soldier'?4:3,
      color: owner==='soldier' ? '#FFB347' : '#FF6B2C'
    });
    Game.audio.play('shoot');
  }

  function handleSetupInput(dt){
    var ptr = Game.input.pointer;
    if(dragSoldier === null){
      if(ptr.down){
        for(var i=0;i<soldiers.length;i++){
          var s = soldiers[i];
          if(s.alive && dist({x:ptr.x,y:ptr.y}, s) < 25){
            dragSoldier = s;
            dragOffset.x = s.x - ptr.x;
            dragOffset.y = s.y - ptr.y;
            Game.audio.play('click');
            break;
          }
        }
      }
    } else {
      if(ptr.down){
        dragSoldier.x = Game.util.clamp(ptr.x + dragOffset.x, 20, 940);
        dragSoldier.y = Game.util.clamp(ptr.y + dragOffset.y, 20, 520);
      } else {
        var best=null, bestDist=Infinity;
        for(var c=0;c<coverPoints.length;c++){
          var cp = coverPoints[c];
          var occupied = false;
          for(var s2=0;s2<soldiers.length;s2++){
            if(soldiers[s2] !== dragSoldier && soldiers[s2].alive && dist(soldiers[s2], cp) < 15){ occupied=true; break; }
          }
          if(occupied) continue;
          var d = dist(dragSoldier, cp);
          if(d < bestDist){ bestDist=d; best=cp; }
        }
        if(best){ dragSoldier.x=best.x; dragSoldier.y=best.y; }
        dragSoldier = null;
      }
    }
    if(Game.input.pressed('a') && dragSoldier === null){
      startWave();
    }
  }

  function updateGame(dt){
    if(phase === 'setup'){
      handleSetupInput(dt);
      return;
    }
    if(spawnQueue.length > 0){
      spawnTimer -= dt;
      if(spawnTimer <= 0){
        var type = spawnQueue.shift();
        enemies.push(createEnemy(type));
        spawnTimer = Math.max(0.4, spawnInterval - wave*0.1);
      }
    }
    for(var i=0;i<soldiers.length;i++){
      var s = soldiers[i];
      if(!s.alive) continue;
      s.fireCooldown -= dt;
      var target = findNearestEnemy(s);
      if(target && dist(s,target) < 320 && s.fireCooldown <= 0){
        fireBullet(s, target, 'soldier');
        s.fireCooldown = 0.8;
      }
    }
    for(var j=0;j<enemies.length;j++){
      var e = enemies[j];
      if(!e.alive) continue;
      var target = findNearestSoldier(e);
      if(target){
        var d = dist(e,target);
        if(d > 20){
          var angle = Math.atan2(target.y - e.y, target.x - e.x);
          e.x += Math.cos(angle) * e.speed * dt;
          e.y += Math.sin(angle) * e.speed * dt;
        }
        e.fireCooldown -= dt;
        if(d < 280 && e.fireCooldown <= 0){
          fireBullet(e, target, 'enemy');
          e.fireCooldown = e.fireRate;
        }
      }
    }
    for(var k=bullets.length-1;k>=0;k--){
      var b = bullets[k];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if(b.x < -20 || b.x > 980 || b.y < -20 || b.y > 560){ bullets.splice(k,1); continue; }
      if(b.owner === 'soldier'){
        for(var m=enemies.length-1;m>=0;m--){
          var en = enemies[m];
          if(!en.alive) continue;
          if(Math.abs(b.x - en.x) < en.radius + b.radius && Math.abs(b.y - en.y) < en.radius + b.radius){
            en.hp -= b.damage;
            Game.fx.burst(b.x, b.y, '#FFB347', 6, 80);
            Game.audio.play('hit');
            if(en.hp <= 0){
              en.alive = false;
              Game.addScore(en.type==='infantry'?10: en.type==='runner'?15:30);
              Game.fx.burst(en.x, en.y, en.color, 18, 160);
              Game.fx.shake(5,0.2);
              Game.audio.play('boom');
            }
            bullets.splice(k,1);
            break;
          }
        }
      } else {
        for(var s2=soldiers.length-1;s2>=0;s2--){
          var sol = soldiers[s2];
          if(!sol.alive) continue;
          var rr = 16 + b.radius;
          if(Math.abs(b.x - sol.x) < rr && Math.abs(b.y - sol.y) < rr){
            var dmg = b.damage;
            if(isInCover(sol)) dmg *= 0.5;
            sol.hp -= dmg;
            Game.fx.burst(b.x, b.y, '#FF6B2C', 8, 90);
            Game.audio.play('hit');
            if(sol.hp <= 0){
              sol.alive = false;
              Game.loseLife();
              Game.fx.burst(sol.x, sol.y, '#EDF1F5', 20, 180);
              Game.fx.shake(10,0.4);
              Game.audio.play('boom');
            }
            bullets.splice(k,1);
            break;
          }
        }
      }
    }
    for(var r=enemies.length-1;r>=0;r--){ if(!enemies[r].alive) enemies.splice(r,1); }
    if(spawnQueue.length === 0 && enemies.length === 0){
      if(wave >= 5){
        Game.over(true);
      } else {
        phase = 'setup';
        wave++;
        Game.addScore(50);
        Game.audio.play('power');
        for(var s3=0;s3<soldiers.length;s3++) soldiers[s3].fireCooldown = 0;
      }
    }
  }

  function drawBackground(ctx){
    var g = ctx.createLinearGradient(0,0,0,540);
    g.addColorStop(0,'#141A21');
    g.addColorStop(1,'#0E1216');
    ctx.fillStyle = g;
    ctx.fillRect(0,0,960,540);
    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 1;
    for(var i=0;i<960;i+=40){ ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,540);ctx.stroke(); }
    for(var j=0;j<540;j+=40){ ctx.beginPath();ctx.moveTo(0,j);ctx.lineTo(960,j);ctx.stroke(); }
    // road
    ctx.fillStyle = '#1A1D22';
    ctx.fillRect(0,240,960,60);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.setLineDash([20,30]);
    ctx.beginPath();ctx.moveTo(0,270);ctx.lineTo(960,270);ctx.stroke();
    ctx.setLineDash([]);
    // building ruins
    var ruins = [{x:50,y:50,w:200,h:150},{x:700,y:40,w:180,h:120},{x:80,y:370,w:180,h:130},{x:720,y:390,w:160,h:110},{x:400,y:30,w:140,h:90},{x:420,y:430,w:120,h:80}];
    for(var r=0;r<ruins.length;r++){
      var ru = ruins[r];
      ctx.fillStyle = '#242B33';
      ctx.fillRect(ru.x,ru.y,ru.w,ru.h);
      ctx.fillStyle = '#1C2126';
      ctx.fillRect(ru.x+5,ru.y+5,ru.w-10,ru.h-10);
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.strokeRect(ru.x,ru.y,ru.w,ru.h);
    }
    // craters
    var craters = [{x:300,y:200,r:30},{x:600,y:320,r:40},{x:500,y:120,r:20},{x:820,y:200,r:25},{x:200,y:460,r:35}];
    for(var c=0;c<craters.length;c++){
      var cr = craters[c];
      var cg = ctx.createRadialGradient(cr.x,cr.y,2,cr.x,cr.y,cr.r);
      cg.addColorStop(0,'#0A0D10');
      cg.addColorStop(1,'#262C33');
      ctx.fillStyle = cg;
      ctx.beginPath();ctx.arc(cr.x,cr.y,cr.r,0,6.283);ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 2;
      ctx.beginPath();ctx.arc(cr.x,cr.y,cr.r+2,0,6.283);ctx.stroke();
    }
    // ground shards (broken glass pieces)
    ctx.fillStyle = 'rgba(255,107,44,0.15)';
    for(var gsh=0; gsh<12; gsh++){
      var sx = (gsh*173)%960, sy = (gsh*211)%540;
      ctx.save();
      ctx.translate(sx,sy);
      ctx.rotate((gsh%5)*0.5);
      ctx.beginPath();
      ctx.moveTo(0,0); ctx.lineTo(6,-2); ctx.lineTo(12,4); ctx.lineTo(4,10);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  function drawCoverPoints(ctx){
    for(var i=0;i<coverPoints.length;i++){
      var cp = coverPoints[i];
      // sandbag arcs
      ctx.save();
      ctx.translate(cp.x, cp.y);
      for(var b=0;b<5;b++){
        var angle = b * 1.2 + 0.3;
        var bx = Math.cos(angle)*14, by = Math.sin(angle)*14;
        var bg = ctx.createRadialGradient(bx,by,1,bx,by,8);
        bg.addColorStop(0,'#8A7A5A');
        bg.addColorStop(1,'#4A4030');
        ctx.fillStyle = bg;
        ctx.beginPath();ctx.arc(bx,by,8,0,6.283);ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
      // highlight ring
      ctx.strokeStyle = 'rgba(255,179,71,0.2)';
      ctx.lineWidth = 2;
      ctx.beginPath();ctx.arc(cp.x, cp.y, 26, 0, 6.283);ctx.stroke();
    }
  }

  function drawSoldierShape(ctx, s){
    var angle = 0;
    var enemy = findNearestEnemy(s);
    if(enemy) angle = Math.atan2(enemy.y - s.y, enemy.x - s.x);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(angle);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();ctx.ellipse(0,0,16,14,0,0,6.283);ctx.fill();
    // legs
    ctx.fillStyle = '#3E4A32';
    ctx.beginPath();ctx.ellipse(-5,6,5,4,0,0,6.283);ctx.fill();
    ctx.beginPath();ctx.ellipse(5,6,5,4,0,0,6.283);ctx.fill();
    // body
    var bg = ctx.createLinearGradient(0,-12,0,12);
    bg.addColorStop(0,'#8B9A6A');
    bg.addColorStop(1,'#5A6644');
    ctx.fillStyle = bg;
    ctx.beginPath();ctx.ellipse(0,0,11,13,0,0,6.283);ctx.fill();
    // shoulders
    ctx.fillStyle = '#4D593B';
    ctx.beginPath();ctx.arc(-6,-2,4,0,6.283);ctx.fill();
    ctx.beginPath();ctx.arc(6,-2,4,0,6.283);ctx.fill();
    // accent patch
    ctx.fillStyle = '#FF6B2C';
    ctx.beginPath();ctx.arc(6,2,2.5,0,6.283);ctx.fill();
    // helmet
    var hg = ctx.createRadialGradient(0,-6,1,0,-6,6);
    hg.addColorStop(0,'#6B7A4A');
    hg.addColorStop(1,'#3A4228');
    ctx.fillStyle = hg;
    ctx.beginPath();ctx.arc(0,-6,6,0,6.283);ctx.fill();
    // weapon
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 3;
    ctx.beginPath();ctx.moveTo(12,0);ctx.lineTo(24,0);ctx.stroke();
    ctx.restore();
    // if dragging highlight
    if(dragSoldier === s){
      ctx.strokeStyle = '#FFB347';
      ctx.lineWidth = 2;
      ctx.beginPath();ctx.arc(s.x,s.y,22,0,6.283);ctx.stroke();
    }
  }

  function drawEnemyShape(ctx, e){
    var target = findNearestSoldier(e);
    var angle = target ? Math.atan2(target.y - e.y, target.x - e.x) : 0;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(angle);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();ctx.ellipse(0,0,e.radius,e.radius-2,0,0,6.283);ctx.fill();
    if(e.type === 'runner'){
      ctx.fillStyle = '#D14D4D';
      ctx.beginPath();ctx.ellipse(0,0,10,12,0,0,6.283);ctx.fill();
      ctx.fillStyle = '#8B2F2F';
      ctx.beginPath();ctx.arc(0,-4,4,0,6.283);ctx.fill();
      ctx.fillStyle = '#FF6B2C';
      ctx.beginPath();ctx.arc(8,0,2.5,0,6.283);ctx.fill();
    } else if(e.type === 'heavy'){
      ctx.fillStyle = '#6B7280';
      ctx.beginPath();ctx.ellipse(0,0,16,16,0,0,6.283);ctx.fill();
      ctx.fillStyle = '#4A505A';
      ctx.beginPath();ctx.ellipse(0,0,11,11,0,0,6.283);ctx.fill();
      ctx.fillStyle = '#FF6B2C';
      ctx.beginPath();ctx.arc(10,0,3,0,6.283);ctx.fill();
    } else {
      ctx.fillStyle = '#B85C38';
      ctx.beginPath();ctx.ellipse(0,0,12,13,0,0,6.283);ctx.fill();
      ctx.fillStyle = '#7A3A24';
      ctx.beginPath();ctx.arc(0,-4,5,0,6.283);ctx.fill();
      ctx.fillStyle = '#FF6B2C';
      ctx.beginPath();ctx.arc(9,0,2.5,0,6.283);ctx.fill();
    }
    ctx.restore();
  }

  function drawBullets(ctx){
    for(var i=0;i<bullets.length;i++){
      var b = bullets[i];
      ctx.fillStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();ctx.arc(b.x,b.y,b.radius,0,6.283);ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  function drawUI(ctx){
    ctx.textAlign = 'center';
    if(phase === 'setup'){
      ctx.fillStyle = 'rgba(16,20,24,0.8)';
      ctx.fillRect(280, 20, 400, 60);
      ctx.fillStyle = '#EDF1F5';
      ctx.font = 'bold 22px "Reem Kufi", "IBM Plex Sans Arabic", system-ui, sans-serif';
      ctx.fillText('اسحب الجنود إلى نقاط الغطاء', 480, 48);
      ctx.font = '18px "IBM Plex Sans Arabic", system-ui, sans-serif';
      ctx.fillStyle = '#FFB347';
      ctx.fillText('ثم اضغط مسافة أو زر بدء لبدء الموجة ' + wave, 480, 75);
    } else if(phase === 'combat'){
      ctx.fillStyle = 'rgba(16,20,24,0.7)';
      ctx.fillRect(10, 10, 120, 32);
      ctx.fillStyle = '#EDF1F5';
      ctx.font = 'bold 16px "Reem Kufi", system-ui, sans-serif';
      ctx.fillText('الموجة ' + wave + ' | الأعداء ' + (enemies.length + spawnQueue.length), 70, 32);
    }
  }

  function drawGame(ctx){
    drawBackground(ctx);
    drawCoverPoints(ctx);
    drawBullets(ctx);
    for(var i=0;i<enemies.length;i++){ if(enemies[i].alive) drawEnemyShape(ctx, enemies[i]); }
    for(var j=0;j<soldiers.length;j++){ if(soldiers[j].alive) drawSoldierShape(ctx, soldiers[j]); }
    drawUI(ctx);
  }

  Game.define({
    id: 'clash',
    lives: 3,
    init: initGame,
    update: updateGame,
    draw: drawGame
  });
})();
