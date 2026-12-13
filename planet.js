// Ray-cast ocean and cloud deck. The world and the runway share a local tangent plane.
function planet(canvas) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false })
  if (!gl) throw Error('WebGL is required. Enable graphics acceleration and reopen Periapsis.')
  const program = gl.createProgram()
  function shader(type, src) {
    const sh = gl.createShader(type)
    gl.shaderSource(sh, src)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh))
    gl.attachShader(program, sh)
  }
  shader(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}')
  shader(
    gl.FRAGMENT_SHADER,
    `
precision highp float;
uniform vec2 size, pos;
uniform float h,roll,head,horizon,clock,night;
uniform sampler2D tex;
uniform vec4 storm;
uniform vec2 gap;
uniform float weatherTime;
float n(vec2 p){return texture2D(tex,(p+.5)/256.).r;}
float fb(vec2 p){
 float v=0.,a=.52;
 for(int i=0;i<7;i++){v+=a*n(p);p=mat2(1.66,1.22,-1.22,1.66)*p+3.7;a*=.49;}
 return v;
}
float hash(vec2 p){return fract(sin(dot(mod(p,2000.),vec2(41.23,79.12)))*4385.545);}
void main(){
 vec2 uv=(gl_FragCoord.xy-size*.5)/size.y;
 vec2 q=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*uv;
 float orbit=smoothstep(5000.,96000.,h);
 mat2 bearing=mat2(cos(head),-sin(head),sin(head),cos(head));
 vec2 ray=bearing*vec2(q.x/.94,1.);
 float y=q.y+horizon-.5+.165*orbit*q.x*q.x;
 float x=q.x+head;
 vec2 sun=vec2(.21,.028);
 float d=length(vec2(x,y)-sun);
 float light=exp(-abs(x-.21)*1.6);
 vec3 dusk=vec3(1.,.39,.16), blue=vec3(.06,.48,1.);
 vec3 rim=mix(blue,dusk,smoothstep(.34,.94,light));
 vec3 sky=mix(vec3(.085,.38,.69),vec3(.006,.014,.052),orbit);
 sky+=vec3(.05,.12,.21)*fb(vec2(x,y)*4.+3.)*orbit;
 sky+=vec3(.55,.4,.32)*exp(-max(0.,y)*6.)*(1.-orbit);
 vec2 star=vec2(x,y)*540.;
 float seed=hash(floor(star));
 sky+=step(.994,seed)*(1.-smoothstep(0.,.5,length(fract(star)-.5)))*max(night,orbit)*(.4+hash(floor(star)+4.));
 vec3 col=sky;
 if(y<0.){
   float dist=(h+3.)*.94/(-y+.185*orbit);
   vec2 p=pos+ray*dist;
   vec2 st=p/44000.;
   float coast=fb(st)+.12*sin(st.x*2.)-.28*exp(-abs(p.x)*.00012);
   float land=smoothstep(.52,.535,coast);
   float a=fb(st*15.);
   vec3 sea=mix(vec3(.008,.058,.16),vec3(.025,.32,.49),a*.6+coast*.7);
   sea+=vec3(.03,.52,.44)*smoothstep(.46,.524,coast);
   vec3 ground=mix(sea,mix(vec3(.04,.145,.15),vec3(.39,.41,.29),a),land);
   float glint=exp(-abs(x-.21)*8.)*(.25+.75*n(st*240.));
   ground+=vec3(1.,.53,.25)*glint*(1.-land)*(.45+orbit);
   vec2 c=st*vec2(.61,1.45)+vec2(clock*.004,0.);
   c+=.64*vec2(n(c*.9),n(c+37.));
   float cover=fb(c)+.14*a;
   float shadow=fb(c+vec2(.04,.09))+.14*a;
   float fade=smoothstep(1400.,4800.,h);
   ground*=1.-.57*smoothstep(.5,.67,shadow)*fade;
   vec3 clouds=mix(vec3(.17,.28,.48),vec3(1.,.98,.93),clamp(.52+4.*(cover-shadow)+.52*(a-.45),0.,1.));
   clouds+=vec3(.39,.12,.015)*light;
   // Short waves deform the reflection as the camera descends.
   if(h<12000.){
     vec2 w=p*vec2(.007,.038);
     float wave=n(w+vec2(clock*.55,clock*.19))*.5+n(w*2.6-clock*.52)*.3+n(w*6.1+clock*.8)*.2;
     float fresnel=1.-smoothstep(0.,.62,-y);
     float sunpath=exp(-abs(x-.21+(wave-.5)*.35)*12.);
     vec3 seaColor=mix(vec3(.014,.11,.18),vec3(.155,.39,.54),fresnel);
     seaColor+=vec3(.05,.13,.17)*(wave-.5)*1.55;
     seaColor+=vec3(1.,.58,.35)*sunpath*(.18+smoothstep(.53,.85,wave)*1.9);
     float shelf=smoothstep(.36,.53,coast+wave*.048);
     seaColor+=vec3(.01,.21,.19)*shelf;
     ground=mix(ground,seaColor,(1.-land)*(1.-smoothstep(5000.,12000.,h)));
   }
   col=mix(ground,clouds,smoothstep(.48,.7,cover)*fade);
   col=mix(col,vec3(.35,.61,.84),.55*exp(y*8.));
   col*=.45+.63*light;
 }
 if(night>.5){
   float band=.145+.052*sin(x*8.+clock*.15)+.036*n(vec2(x*18.,clock*.08));
   float curtains=.36+.64*n(vec2(x*132.,clock*.22));
   float aurora=exp(-abs(y-band)*mix(9.,51.,step(y,band)))*curtains;
   if(y>0.){
     col=vec3(.012,.018,.08)+vec3(.12,.055,.23)*fb(vec2(x,y)*6.);
     col+=vec3(.76,.84,1.)*step(.982,seed)*(1.-smoothstep(.05,.49,length(fract(star)-.5)));
     col+=mix(vec3(.04,.94,.73),vec3(.39,.12,.92),smoothstep(0.,.14,y-band))*aurora;
     float moon=length(vec2(x+.36,y-.26));
     col+=vec3(.54,.76,1.)*(.003/(moon+.008)+.86*(1.-smoothstep(.038,.039,moon)));
   }else{
     col*=vec3(.14,.23,.49);
     col+=vec3(.07,.4,.45)*exp(y*5.)*curtains*.38;
   }
   col+=vec3(.25,.36,.95)*(.5*exp(-abs(y)*36.)+.2*exp(-abs(y)*6.));
 }else{
 col+=rim*(.65*exp(-abs(y)*39.)+.31*exp(-abs(y)*9.));
 col+=vec3(1.,.53,.18)*(.032/(d+.026)+.23*exp(-abs(y-.028)*240.)*exp(-d*5.));
 col+=vec3(1.,.92,.72)*(1.-smoothstep(.015,.018,d));
 }
 // A broken marine layer, lit from above, with a softer underside.
 if(h<13000.){
   float dh=3100.-h;
   if(y*dh>0. && abs(y)>.002){
     float range=abs(dh)*.94/abs(y);
     vec2 samplePos=(pos+ray*range)*.00043+vec2(.03*clock,0.);
     float base=fb(samplePos*vec2(.65,1.));
     float edge=fb(samplePos*vec2(.65,1.)+vec2(.025,-.034));
     float mask=smoothstep(.47,.68,base)*(1.-smoothstep(9000.,38000.,range));
     float depth=smoothstep(0.,700.,abs(dh))*(1.-smoothstep(7000.,13000.,h));
     float shade=clamp(.44+(base-edge)*4.+(base-.55)*1.6,0.,1.);
     vec3 cloud=mix(vec3(.41,.54,.73),vec3(1.,.99,.92),shade);
     if(dh>0.)cloud*=vec3(.72,.75,.87);
     cloud+=vec3(.28,.11,.02)*exp(-abs(x-.21)*4.);
     if(night>.5)cloud*=vec3(.25,.35,.55);
     col=mix(col,cloud,mask*depth*.9);
   }
   float mist=exp(-abs(dh)*.0027)*(.22+.35*n(q*6.+pos/650.));
   col=mix(col,night>.5?vec3(.2,.32,.54):vec3(.85,.89,.95),mist);
 }
 // A sunlit shelf of cloud and a translucent rain shaft. Intersect
 // the view ray with the weather band in the same coordinates as flight.
 if(storm.x>.5 && -pos.y>storm.y && -pos.y<49000. && ray.y>.05){
   float ahead=-pos.y-storm.y;
   float axial=min(ahead*.63,max(480.,-pos.y-storm.z+1050.));
   float dist=axial/ray.y;
   float across=pos.x+dist*ray.x-storm.w;
   float alt=h+dist*y/.94;
   vec2 layer=vec2(across,alt)*.0006;
   float billows=fb(layer+vec2(weatherTime*.021,.0));
   float lightEdge=fb(layer+vec2(weatherTime*.021,.065));
   float roof=2200.+3800.*billows;
   float base=470.+640.*billows;
   float body=smoothstep(base-180.,base+65.,alt)*(1.-smoothstep(roof-650.,roof,alt));
   float gapMask=smoothstep(gap.x,gap.y,abs(across)+490.*(billows-.5));
   float cover=mix(gapMask,1.,smoothstep(620.,1800.,alt));
   float streak=n(vec2(across*.028+alt*.0013,alt*.0007+weatherTime*.25));
   float rain=gapMask*(.57+.29*streak)*(1.-smoothstep(base,base+200.,alt))*smoothstep(-90.,50.,alt);
   float lightBand=clamp(.3+2.6*(lightEdge-billows)+.36*billows+.35*smoothstep(1500.,roof,alt),0.,1.);
   vec3 vapor=mix(vec3(.025,.055,.128),vec3(.57,.69,.81),lightBand);
   vapor+=vec3(1.,.57,.26)*smoothstep(roof-1250.,roof,alt)*light;
   if(night>.5)vapor*=vec3(.27,.42,.61);
   float fade=(1.-smoothstep(30000.,49000.,-pos.y))*smoothstep(0.,1100.,ahead);
   col=mix(col,vapor,clamp(body*cover+rain,0.,1.)*fade);
   // Underside perspective continues overhead after entering the shelf.
   if(y>.001 && h<940.){
     float above=max(30.,895.-h)*.94/y;
     vec2 p=(pos+ray*above)*.00065;
     float under=fb(p+vec2(weatherTime*.019,0.));
     float shadow=smoothstep(0.,1300.,ahead-above*ray.y)*(1.-smoothstep(0.,1650.,-pos.y-storm.z-above*ray.y));
     vec3 ceiling=mix(vec3(.055,.086,.16),vec3(.48,.57,.68),under);
     col=mix(col,ceiling*(night>.5?.43:1.),shadow*.85*(1.-smoothstep(710.,940.,h))*smoothstep(.0,.13,y));
   }
 }
 col*=1.-.25*dot(uv,uv);
 gl_FragColor=vec4(col,1.);
}`,
  )
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const p = gl.getAttribLocation(program, 'p')
  gl.enableVertexAttribArray(p)
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
  let seed = 123
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.LUMINANCE,
    256,
    256,
    0,
    gl.LUMINANCE,
    gl.UNSIGNED_BYTE,
    Uint8Array.from({ length: 65536 }, () => random() * 256),
  )
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  const loc = (name) => gl.getUniformLocation(program, name)
  const u = Object.fromEntries(
    'size pos h roll head horizon clock night storm gap weatherTime'.split(' ').map((k) => [k, loc(k)]),
  )
  return (s, roll, horizon, t) => {
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(u.size, canvas.width, canvas.height)
    gl.uniform1f(u.night, s.night ? 1 : 0)
    const band = Flight.squall
    gl.uniform4f(u.storm, s.front ? 1 : 0, band.near, band.far, Flight.gapX(s))
    gl.uniform1f(u.weatherTime, s.time * 0.5)
    gl.uniform2f(u.gap, band.clear, band.edge)
    gl.uniform2f(u.pos, s.x, -s.range)
    for (const key of ['h', 'head', 'roll', 'horizon', 'clock'])
      gl.uniform1f(u[key], { h: s.h, head: s.heading, roll, horizon, clock: t }[key])
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
