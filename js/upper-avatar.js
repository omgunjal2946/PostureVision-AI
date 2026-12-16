/**
 * Local upper-body illustration, used until WebGL/Three is ready or when offline.
 * Only available calibrated angles animate this generic avatar. It is not a scan,
 * reconstruction, or measurement of the person's appearance.
 */
export function paintUpperAvatar(canvas, rows = [], view = 'perspective', reference = true) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width, h = canvas.height;
  const values = Object.fromEntries(rows.filter(r => r.usable && Number.isFinite(r.delta)).map(r => [r.key, r.delta]));
  const profile = view === 'side', threeQuarter = view === 'perspective';
  const rad = x => Math.max(-45, Math.min(45, x || 0)) * Math.PI / 180;
  const shoulder = profile ? values.forward : threeQuarter ? (values.side || 0)*.86 + (values.forward || 0)*.50 : values.side;
  const head = profile ? values.neckForward : threeQuarter ? (values.neckSide || 0)*.86 + (values.neckForward || 0)*.50 : values.neckSide;
  const tilt = rad(shoulder);
  const headTilt = rad(head);
  const turn = threeQuarter ? .35 : profile ? .98 : 0;
  ctx.clearRect(0,0,w,h);
  const background = ctx.createLinearGradient(0,0,0,h);
  background.addColorStop(0,'#f9fbfd'); background.addColorStop(1,'#e4ebf2');
  ctx.fillStyle=background;ctx.fillRect(0,0,w,h);
  // Subtle neutral studio background.
  ctx.fillStyle='#dce5ed';ctx.beginPath();ctx.ellipse(w/2,h*.93,w*.25,h*.04,0,0,Math.PI*2);ctx.fill();
  ctx.save();ctx.translate(w/2,h*.89);
  const scale=Math.min(w/480,h/360);ctx.scale(scale,scale);
  function shape(d, fill, stroke, width=1){const p=new Path2D(d);if(fill){ctx.fillStyle=fill;ctx.fill(p);}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke(p);}}
  function gradient(x0,y0,x1,y1,stops){const g=ctx.createLinearGradient(x0,y0,x1,y1);for(const [at,c] of stops)g.addColorStop(at,c);return g;}
  const skin=gradient(-45,-180,45,-110,[[0,'#956952'],[.42,'#c99171'],[.76,'#e7b698'],[1,'#a9755c']]);
  const face=gradient(-55,-275,60,-145,[[0,'#a56c52'],[.4,'#e4b08d'],[.67,'#f0c6a7'],[1,'#b98265']]);
  const hair=gradient(-50,-280,50,-208,[[0,'#17202a'],[.45,'#34404b'],[1,'#161b22']]);
  const shirt=gradient(-125,-100,120,22,[[0,'#445d72'],[.4,'#6c859a'],[.73,'#4d6a81'],[1,'#314859']]);
  // Reference is a centerline showing a neutral illustration, not a clinical ideal.
  if(reference){
    ctx.setLineDash([5,5]);ctx.strokeStyle='#91b6ac';ctx.lineWidth=1.7;
    ctx.beginPath();ctx.moveTo(0,8);ctx.lineTo(0,-267);ctx.stroke();
    ctx.beginPath();ctx.moveTo(-113,-115);ctx.lineTo(113,-115);ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle='#5c8179';ctx.font='11px system-ui';ctx.fillText('Reference',8,-260);
  }
  ctx.rotate(tilt);
  const bodyWidth=profile?.58:threeQuarter?.88:1;
  ctx.save();ctx.scale(bodyWidth,1);
  shape('M -126 0 C -122 -52 -127 -82 -98 -105 C -78 -120 -40 -121 -24 -142 L 25 -142 C 44 -121 86 -118 106 -99 C 126 -78 123 -43 126 0 Q 0 20 -126 0 Z',shirt,'#41576a');
  shape('M -101 -102 C -88 -63 -86 -26 -88 1 M 101 -100 C 88 -62 87 -30 89 1 M -65 -105 Q -39 -92 -32 -81 M 64 -105 Q 39 -92 32 -81',null,'#344e642e',2);
  // Neck and collar sit physically inside the shirt opening.
  shape('M -27 -145 L -27 -111 Q 0 -83 27 -111 L 27 -145 Z',skin,'#a7745d');
  shape('M -35 -122 Q 0 -92 35 -122 L 30 -108 Q 0 -76 -30 -108 Z','#354d60');
  ctx.restore();

  // Articulate the head around the shoulder/neck root; no lower body is depicted.
  ctx.translate(0,-134);ctx.rotate(headTilt-tilt);
  ctx.translate(turn*10,0);
  if(profile){
    shape('M -39 -28 C -48 -66 -53 -112 -27 -137 C -8 -156 32 -147 45 -126 C 56 -112 54 -92 60 -80 L 68 -69 L 55 -63 L 57 -54 L 53 -51 L 54 -45 Q 52 -30 25 -30 L 17 -12 Q -14 -9 -28 -24 Z',face,'#a47761');
    shape('M -43 -69 C -62 -103 -50 -143 -15 -152 C 28 -164 52 -138 47 -111 Q 34 -127 19 -122 Q 2 -113 -21 -116 Q -26 -94 -31 -75 Z',hair);
    shape('M -12 -76 C -27 -89 -40 -68 -27 -50 C -20 -45 -14 -53 -12 -61',skin,'#a77963');
    shape('M 35 -90 Q 45 -93 49 -88',null,'#41372f',2);
    shape('M 36 -82 Q 42 -85 47 -82',null,'#665344',1.8);
    shape('M 47 -52 Q 52 -53 57 -52',null,'#996453',1.4);
  }else{
    // Front and three-quarter views use a natural jawline, subtle facial cues and hair.
    ctx.scale(threeQuarter?.86:1,1);
    shape('M -47 -99 C -63 -112 -68 -85 -53 -65 L -44 -62 Z',skin,'#aa765e');
    if(!threeQuarter)shape('M 47 -99 C 63 -112 68 -85 53 -65 L 44 -62 Z',skin,'#aa765e');
    shape('M -49 -106 C -49 -145 -22 -159 0 -158 C 32 -159 51 -141 52 -106 L 46 -66 C 41 -47 26 -30 0 -27 C -20 -31 -37 -47 -43 -65 Z',face,'#a47761');
    shape('M -49 -92 C -65 -124 -53 -151 -31 -161 C -3 -177 42 -161 53 -132 L 52 -95 L 44 -116 C 33 -129 33 -135 31 -139 C 6 -121 -9 -132 -29 -139 Q -45 -126 -44 -100 Z',hair);
    shape('M -37 -105 Q -24 -112 -10 -105 M 11 -105 Q 24 -111 37 -104',null,'#544238',2.4);
    shape('M -34 -96 Q -23 -101 -13 -95 Q -24 -92 -34 -96 M 13 -95 Q 25 -101 35 -95 Q 24 -91 13 -95','#f6e9dc','#755d50',.8);
    for(const x of [-23,24]){ctx.fillStyle='#5b594c';ctx.beginPath();ctx.ellipse(x,-96,3.8,2.9,0,0,Math.PI*2);ctx.fill();}
    shape('M 0 -100 Q -7 -82 -5 -78 Q 0 -74 7 -78',null,'#ae7b62',1.2);
    shape('M -14 -59 Q 0 -55 14 -59 M -7 -53 Q 0 -51 7 -53',null,'#986450',1.4);
    shape('M -42 -66 Q -32 -49 -19 -40 M 24 -39 Q 39 -49 45 -65',null,'#be8a71',1);
  }
  ctx.restore();
}
