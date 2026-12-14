import * as THREE from 'three';

// Local +Z faces the courtyard. All dimensions are illustrative, in metres.
export function bakery(anchor, surfaces) {
  const root = new THREE.Group();
  root.position.copy(anchor);
  root.rotation.y = -Math.PI / 2;
  const cube = new THREE.BoxGeometry(), ball = new THREE.SphereGeometry(.5, 16, 10);
  const opaque = new THREE.MeshStandardMaterial();
  const glass = new THREE.MeshStandardMaterial({ transparent: true, opacity: .17, roughness: .18, depthWrite: false });
  const glazing = new THREE.MeshStandardMaterial({
    color: 0x62838e, transparent: true, opacity: .26, roughness: .065,
    metalness: .38, envMap: surfaces.environment(), envMapIntensity: 1.45, depthWrite: false
  });
  const lamp = new THREE.MeshBasicMaterial();
  const oak = surfaces.material('brown_planks_03');
  const stone = surfaces.material('concrete_floor_02');
  stone.roughness = .48;
  const ceiling = new THREE.Group();
  ceiling.name = 'ceiling';

  const proxy = new THREE.Group();
  proxy.name = 'proxy';
  root.add(proxy);
  const hall = new THREE.Group();
  hall.name = 'hallProxy';
  root.add(hall);
  hall.add(ceiling);
  let section = hall;
  const batches = new Map();
  function part(x,y,z,w,h,d,color,material = opaque,shape = cube,angle = 0) {
    const parent = section === hall && y >= 3.5 ? ceiling : section;
    const key = [parent.id, shape.id, material.id].join(':');
    if (!batches.has(key)) batches.set(key, { parent, shape, material, items: [] });
    const matrix = new THREE.Matrix4().makeRotationY(angle).scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z);
    batches.get(key).items.push([matrix, new THREE.Color(color)]);
  }
  function sign(text,x,y,z,w,h,bg,ink,subtitle) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = Math.round(1024 * h / w);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0,0,1024,canvas.height);
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold ' + Math.round(canvas.height * .6) + 'px sans-serif';
    if (subtitle) {
      const H = canvas.height;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.strokeRect(12,12,1000,H-24);
      ctx.font = 'bold ' + Math.round(H*.46) + 'px serif';
      ctx.fillText(text,605,H*.41,712);
      ctx.font = 'bold ' + Math.round(H*.117) + 'px sans-serif';
      ctx.fillText(subtitle,605,H*.775,712);
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(154,H*.52,85,H*.215,-.28,0,Math.PI*2);
      ctx.stroke();
      for (let i=-1; i<=1; i++) {
        ctx.beginPath();
        ctx.moveTo(126+39*i,H*.44-i*10);
        ctx.quadraticCurveTo(152+39*i,H*.45-i*10,156+39*i,H*.57-i*10);
        ctx.stroke();
      }
    } else {
      ctx.fillText(text,512,canvas.height * .54,950);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.anisotropy = 4;
    map.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({ map, toneMapped:false }));
    mesh.position.set(x,y,z);
    root.add(mesh);
  }

  const iron = 0x424c51, silver = 0xbac1bf, cream = 0xfff4d9;

  part(0,.012,1.7,11,.018,10,0xdcdcd6,stone);
  for (const x of [-3.5,3.5]) {
    part(x,.023,1.7,.11,.002,10,0x637976);
    part(x+.09,.023,1.7,.018,.002,10,0x637976);
  }
  part(-2.5,3.85,3,16,.16,12,iron);
  for (let i=-9; i<=5; i++) {
    part(i,3.68,2.5,.07,.23,11,iron);
    if (i%3===0) part(i,3.54,.75,.25,.05,7.5,0xfff8df,lamp);
  }
  part(-2.5,-.12,-8,16,.24,10,cream,stone);
  part(4,1.9,-7.92,.18,3.8,10,cream);
  part(-9.8,1.9,-7.92,.18,3.8,10,cream);
  part(-2.5,2,-13,16,4,.15,cream);
  for (let i=-9; i<=3; i++) {
    part(i,2.94,-12.91,.016,1.38,.02,silver);
    part(i,3.51,-7,.03,.04,9,iron);
  }
  for (let i=0; i<6; i++) {
    part(-3,.19+i*.38,-7-i,13,.38,1,0xffdfb5,oak);
    part(-3,.35+i*.38,-6.5-i,13,.03,.04,0x503225);
    for (const x of [-4.3,1.6]) {
      part(x,.38+i*.38,-6.88-i,.034,.86,.034,silver);
      part(x,.81+i*.38,-6.88-i,.06,.045,1.02,silver);
    }
    part(-3,.39+i*.38,-6.52-i,13,.04,.08,iron);
  }
  for (let i=-7; i<=3; i++) part(i*1.4,1.85,-3,.056,3.7,.09,iron);
  for (const y of [.09,2.7,3.58]) part(-2.1,y,-3,15.4,.09,.09,iron);
  for (const x of [-5,3.3]) {
    part(x,1.9,-2.7,.7,3.8,.65,cream,stone);
    part(x,.1,-2.7,.73,.2,.68,iron);
  }
  section = root;
  for (let i=-7; i<=3; i++) {
    if (i===-3) continue;
    const x = i*1.4+.7;
    part(x,1.85,-3,1.38,3.7,.04,0xffffff,glazing);
    part(x,1.18,-2.97,1.38,.13,.01,0xe6ebe6);
  }
  for (const x of [-4.12,-2.88]) {
    part(x,1.12,-2.89,.028,.56,.028,silver);
    for (const y of [.88,1.36]) part(x,y,-2.94,.028,.028,.11,silver);
  }
  part(2.11,1.86,-2.88,1.21,.89,.05,iron);
  part(2.11,1.86,-2.84,1.16,.84,.04,0xb89d7f);
  sign('お 知 ら せ',2.11,2.17,-2.81,.72,.13,'#f4efdc','#333934');
  for (let i=0; i<3; i++) {
    const x = 1.75 + .36*i, y = 1.79 + .04*Math.sin(i*4);
    part(x,y,-2.81,.303,.427,.005,[0xfff9e9,0xd7e8ed,0xffedb5][i]);
    sign(['図書委員会','科学研究部','生徒会だより'][i],x,y+.14,-2.798,.265,.06,
      ['#306c62','#45618c','#a84532'][i],'#fffaf1');
    for (let j=0; j<8; j++) {
      const width = j===3 || j===7 ? .13 : .234+.017*Math.sin(j);
      part(x-.119+width/2,y+.07-j*.031,-2.80,width,.005,.008,iron);
    }
    part(x,y+.195,-2.79,.023,.023,.023,iron,opaque,ball);
  }
  sign('1F   サイエンススクエア',-3.54,1.66,-2.90,1.31,.184,'#283f47','#ffffff');
  const indigo = '#192f40', linen = '#ffefd2';
  part(0,2.17,-.688,4.35,.30,.02,0x192f40,new THREE.MeshBasicMaterial({ toneMapped: false }));
  sign('パ ン 販 売',0,2.17,-.672,1.38,.275,indigo,linen,'L U N C H    B A K E R Y');
  sign('S C I E N C E    S Q U A R E',-1.43,2.17,-.67,1.31,.104,indigo,linen);
  sign('お 会 計   →',1.62,2.17,-.67,.74,.143,indigo,linen);
  for (const y of [2.028,2.313]) part(0,y,-.669,4.34,.012,.012,0xffd293,lamp);
  for (const side of [-1,1]) {
    part(side*2.11,1.026,-.799,.055,2.003,.055,iron);
    part(side*2.11,.17,-.799,.101,.29,.102,iron);
  }
  {
    const pattern = document.createElement('canvas');
    pattern.width = 1024;
    const h = pattern.height = 570;
    const ctx = pattern.getContext('2d');
    ctx.fillStyle = indigo;
    ctx.fillRect(0,0,1024,h);
    ctx.strokeStyle = '#dabe88';
    ctx.lineWidth = 5;
    for (let row=0; row<3; row++) {
      for (let col=-1; col<6; col++) {
        const cx = 256*col+128*(row%2), cy = h-118+row*81;
        for (let r=128; r>=20; r-=26) {
          ctx.beginPath();
          ctx.arc(cx,cy,r,Math.PI,Math.PI*2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }
    const cloth = new THREE.PlaneGeometry(.451,.251,32,4);
    const p = cloth.attributes.position;
    for (let j=0; j<p.count; j++) {
      const wave = Math.sin(53*p.getX(j));
      p.setZ(j,.022*wave*(.65-3*p.getY(j)));
      p.setY(j,p.getY(j)+.004*wave);
    }
    cloth.computeVertexNormals();
    const map = new THREE.CanvasTexture(pattern);
    map.colorSpace = THREE.SRGBColorSpace;
    const fabric = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: .94 });
    for (let i = -4; i <= 4; i++) part(i*.46,1.895,-.689,1,1,1,0xffffff,fabric,cloth);
  }

  section = proxy;
  for (const x of [-1,1]) {
    part(x,.815,-1.27,1.995,.07,.9,0xffdcaa,oak);
    part(x,.72,-1.27,1.94,.12,.8,iron);
    for (const dx of [-.85,.85]) {
      for (const z of [-1.58,-.96]) {
        part(x+dx,.4,z,.046,.78,.046,silver);
        part(x+dx,.055,z,.054,.08,.054,iron);
      }
      part(x+dx,.24,-1.27,.04,.045,.64,silver);
    }
    part(x,.42,-1.06,1.89,.5,.044,0xe2bd8e,oak);
    part(x,.024,-1.27,2.32,.003,1.27,0x635041,glass,ball);
  }
  const names = ['あんぱん','メロンパン','クリームパン','焼きそばパン'];
  names.forEach((name,i) => {
    const x = -1.55+i*.79;
    part(x,.87,-1.26,.765,.04,.68,0xffc858);
    for (const s of [-1,1]) {
      part(x+s*.37,.91,-1.26,.02,.09,.68,0xffde8c);
      part(x,.91,-1.26+s*.33,.76,.09,.02,0xffde8c);
    }
    for (let j=0; j<9; j++) {
      const u=x+(j%3-1)*.23, v=-1.26+(Math.floor(j/3)-1)*.205;
      part(u,.945,v,i===3?.212:.18,.115,i===3?.12:.17,[0xa74812,0xf3be51,0xd47a1e,0xb55014][i],opaque,ball);
      part(u,.947,v,.224,.13,.19,0xfff8db,glass,ball);
      for (const dx of [-.045,0,.045]) part(u+dx,.997,v,.013,.008,.076,cream,opaque,ball,.42);
      part(u,.926,v+.077,.212,.009,.04,0xffffff,glass);
    }
    sign(name,x,.98,-.874,.3,.106,'#fffdf1','#3f3023');
    part(x,.938,-.872,.27,.004,.002,[0x9a5343,0x708141,0xdc9b31,0x76462e][i]);
  });
  part(1.62,.87,-1.06,.36,.038,.22,0x145ba7);
  part(1.65,1,-1.42,.08,.3,.07,iron);
  part(1.65,1.17,-1.4,.36,.26,.06,iron);
  sign('お支払い方法',1.65,1.244,-1.366,.322,.054,'#21474c','#ffffff');
  sign('現金  /  タッチ決済',1.65,1.185,-1.366,.322,.064,'#fffdf5','#27343b');
  sign('交通系IC',1.571,1.112,-1.366,.155,.074,'#137969','#ffffff');
  sign('PayPay',1.731,1.112,-1.366,.155,.074,'#be2634','#ffffff');
  for (const {parent,shape,material,items} of batches.values()) {
    const mesh = new THREE.InstancedMesh(shape,material,items.length);
    items.forEach(([matrix,color],i) => {
      mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,color);
    });
    mesh.castShadow = parent !== ceiling && !material.transparent && material !== stone;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }
  const light = new THREE.PointLight(0xffebc7, 3.1, 3.4);
  light.position.set(0,1.985,-1.12);
  light.visible = false;
  light.name = 'counterLight';
  root.add(light);
  return root;
}
