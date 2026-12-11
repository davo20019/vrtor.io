import * as T from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

function mesh(parent, geometry, color, x = 0, y = 0, z = 0) {
  const item = new T.Mesh(geometry, new T.MeshBasicMaterial({ color }));
  item.position.set(x, y, z);
  parent.add(item);
  return item;
}

function texture(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d'), w, h);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function landscape(scene) {
  const sky = mesh(scene, new T.SphereGeometry(65, 64, 32), 0xffffff);
  sky.material.side = T.BackSide;
  sky.material.map = texture(4096, 2048, (ctx, w, h) => {
    ctx.scale(2,2);
    w /= 2;
    h /= 2;
    const gradient = ctx.createLinearGradient(0, 300, 0, 540);
    ['#03051b', '#0a1946', '#344586', '#ef9696'].forEach((c,i) => gradient.addColorStop(i/3,c));
    ctx.fillStyle = gradient;
    ctx.fillRect(0,0,w,h);
    for (let i = 0; i < 4400; i++) {
      ctx.fillStyle = 'rgba(255,255,255,' + Math.random() + ')';
      ctx.fillRect(Math.random()*w, Math.random()*495, .65, .65);
    }
  });
  // Three concentric ridgelines with different profiles and atmospheric haze.
  [0x5c5b92, 0x383f74, 0x19264b].forEach((color, layer) => {
    const points = [];
    const radius = 38 - 9 * layer;
    for (let i = 0; i <= 512; i++) {
      const a = i * Math.PI / 256;
      const h = 2 - layer + 1.3*Math.sin(9*a + layer) + .65*Math.cos(23*a) + .45*Math.sin(53*a) + .5*Math.random();
      const x = Math.sin(a)*radius, z = Math.cos(a)*radius;
      points.push(x, h, z, x, -8, z);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    const faces = [];
    for (let i=0; i<1024; i+=2) faces.push(i,i+1,i+2,i+1,i+3,i+2);
    geometry.setIndex(faces);
    mesh(scene, geometry, color).material.side = T.DoubleSide;
  });
  const floor = mesh(scene, new T.CircleGeometry(14,128), 0xffffff, 0,-1.55);
  floor.rotation.x = -Math.PI/2;
  floor.material.map = texture(2048,2048, ctx => {
    const g = ctx.createRadialGradient(1024,1024,0,1024,1024,1024);
    g.addColorStop(0,'#090f25');
    g.addColorStop(.34,'#1c3250');
    g.addColorStop(1,'#0d1631');
    ctx.fillStyle = g;
    ctx.fillRect(0,0,2048,2048);
    ctx.translate(1024,1024);
    for (let i=0;i<48;i++) {
      ctx.rotate(Math.PI/24);
      ctx.fillStyle = '#0c1931';
      ctx.fillRect(0,120,1,904);
    }
    for (const r of [130,190,230,236,300,385,390,520,800,980]) {
      ctx.beginPath();
      ctx.arc(0,0,r,0,Math.PI*2);
      ctx.strokeStyle = r === 236 || r === 390 ? '#78d8fc' : '#44587e';
      ctx.stroke();
    }
  });
}

function plaque(parent, width, height, y, z, text) {
  const panel = mesh(parent, new T.PlaneGeometry(width,height), 0xffffff, 0,y,z);
  const paint = value => {
    panel.material.map?.dispose();
    panel.material.map = texture(Math.round(144*width/height),144,(c,w,h) => {
      c.fillStyle = '#0a1732';
      c.strokeStyle = '#95dfff';
      c.lineWidth = 4;
      c.beginPath();
      c.roundRect(3,3,w-6,h-6,32);
      c.fill();
      c.stroke();
      c.fillStyle = 'white';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = 'bold 64px sans-serif';
      c.fillText(value,w/2,h/2,w-40);
    });
  };
  panel.material.transparent = true;
  panel.userData.paint = paint;
  paint(text);
  return panel;
}

function arch(parent, radius, z, color) {
  const shape = new T.Shape();
  shape.moveTo(-radius,-1.2);
  shape.lineTo(-radius,.36);
  shape.absarc(0,.36,radius,Math.PI,0,true);
  shape.lineTo(radius,-1.2);
  shape.closePath();
  const geo = new T.ShapeGeometry(shape, 40);
  const pos = geo.attributes.position;
  for (let i=0; i<pos.count; i++) geo.attributes.uv.setXY(i, pos.getX(i)/1.5+.5, (pos.getY(i)+1.2)/2.31);
  return mesh(parent, geo, color, 0,0,z);
}

function portal(scene, color) {
  const group = new T.Group();
  scene.add(group);
  const frame = arch(group,.84,-.05,0x101a34);
  const rim = arch(group,.80,-.02,color);
  arch(group,.775,-.01,0x0a1831);
  const image = arch(group,.75,0,0x203854);
  const title = plaque(group,1.66,.32,-1.05,.05,'');
  mesh(group,new T.BoxGeometry(1.78,.26,.5),0x0e1a33,0,-1.4,0);
  mesh(group,new T.BoxGeometry(1.78,.036,.51),color,0,-1.25,0);
  const light = mesh(group, new T.PlaneGeometry(2.6,3.4),color,0,-1.54,.8);
  light.rotation.x = -Math.PI/2;
  light.material.transparent = true;
  light.material.map = texture(128,128,c => {
    const g = c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'#ffffff99');
    g.addColorStop(1,'#ffffff00');
    c.fillStyle = g;
    c.fillRect(0,0,128,128);
  });
  function set(place) {
    if (place.code === group.name) return;
    group.name = place.code;
    title.userData.paint(place.name);
    const mat = image.material;
    mat.map?.dispose();
    mat.map = null;
    mat.color.set(0x203854);
    mat.needsUpdate = true;
    new T.TextureLoader().load('/assets/pages/'+place.code+'/hero-960.webp', map => {
      if (group.name !== place.code) return map.dispose();
      map.colorSpace = T.SRGBColorSpace;
      map.repeat.x = Math.min(1, 1.5/2.31 * map.image.height/map.image.width);
      map.offset.x = (1-map.repeat.x) * (place.code === 'mona' ? .82 : .5);
      mat.color.set(0xffffff);
      mat.map = map;
      mat.needsUpdate = true;
    });
  }
  return { group, set, targets: [frame,rim,image,title], highlight(on) {
    frame.material.color.set(on ? color : 0x101a34);
    rim.material.color.set(on ? 0xffffff : color);
  }};
}

export function createLobby(canvas, turn) {
  const renderer = new T.WebGLRenderer({ canvas, antialias:true });
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  const xr = renderer.xr;
  xr.enabled = true;
  // Local space puts the portal centers at the starting eye height, seated or standing.
  xr.setReferenceSpaceType('local');
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(50,1,.03,100);
  landscape(scene);
  const portals = [0x7ffaff,0xfdd790,0xc59aff].map(c => portal(scene,c));
  const nav = new T.Group();
  scene.add(nav);
  const prev = plaque(nav,.7,.29,-.99,-2.65,'← Back');
  const page = plaque(nav,.58,.29,-.99,-2.65,'');
  const next = plaque(nav,.7,.29,-.99,-2.65,'Next →');
  prev.position.x = -.72;
  next.position.x = .72;
  prev.userData.select = () => turn(-1);
  next.userData.select = () => turn(1);
  const exit = plaque(nav,1,.3,1.38,-3.65,'Exit VR');
  exit.userData.select = () => xr.getSession()?.end();
  const ray = new T.Raycaster();
  let targets = [], hover;
  const hit = () => ray.intersectObjects(targets,false)[0];
  function point(e) {
    ray.setFromCamera({ x: e.clientX/innerWidth*2-1, y: 1-e.clientY/innerHeight*2 },camera);
    return hit()?.object;
  }
  canvas.onpointermove = e => {
    hover = point(e);
    canvas.style.cursor = hover ? 'pointer' : 'default';
  };
  canvas.onpointerleave = () => { hover = null; };
  canvas.onclick = e => point(e)?.userData.select();
  const controls = [0,1].map(i => {
    const controller = xr.getController(i);
    scene.add(controller);
    const beam = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0,0,-1)]),
      new T.LineBasicMaterial({ color:0xadfaff }));
    controller.add(beam);
    const aim = () => {
      controller.updateWorldMatrix(true,false);
      ray.setFromXRController(controller);
      return hit();
    };
    controller.addEventListener('select', () => aim()?.object.userData.select());
    return () => {
      if (!controller.visible) return;
      const target = aim();
      beam.scale.z = target?.distance ?? 4;
      return target?.object;
    };
  });
  function show(group,count,go) {
    hover = null;
    if (!xr.isPresenting) {
      renderer.setSize(innerWidth,innerHeight,false);
      camera.aspect = innerWidth/innerHeight;
      camera.fov = Math.max(50, 2*Math.atan(.25/camera.aspect)*180/Math.PI);
      camera.position.set(0,0,0);
      camera.quaternion.identity();
      camera.updateProjectionMatrix();
    }
    nav.visible = xr.isPresenting;
    page.userData.paint(count);
    targets = nav.visible ? [prev,next,exit] : [];
    portals.forEach((portal,i) => {
      const place = group[i];
      portal.group.visible = !!place;
      if (!place) return;
      const angle = (i - (group.length-1)/2) * (xr.isPresenting ? .54 : .39);
      const distance = xr.isPresenting ? 3.7 : Math.max(5.1,group.length===3 ? 8.3/camera.aspect : 0);
      portal.group.position.set(distance*Math.sin(angle),0,-distance*Math.cos(angle));
      portal.group.rotation.y = -angle;
      portal.set(place);
      for (const item of portal.targets) item.userData.select = () => go(i);
      targets.push(...portal.targets);
    });
    scene.updateMatrixWorld();
  }
  renderer.setAnimationLoop(() => {
    const aimed = xr.isPresenting ? controls.map(read => read()) : [hover];
    for (const p of portals) p.highlight(aimed.some(obj => obj && obj.parent === p.group));
    for (const item of [prev,next,exit]) item.material.color.set(aimed.includes(item) ? 0x75ffff : 0xffffff);
    renderer.render(scene,camera);
  });
  return { show, xr };
}
