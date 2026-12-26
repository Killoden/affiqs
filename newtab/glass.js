// Рисует обои и жидкое стекло на видеокарте.
// Обои -> маленькая текстура -> размытие -> финальный проход с преломлением.
(() => {
  const HEAD = `#version 300 es
precision highp float; in vec2 v; out vec4 o;
uniform float uT, uAspect; uniform vec3 uBase, uDeep, uBright, uGlow; uniform vec2 uTilt;`;
  const N = 5; // 0 док, 1 капля под курсором, 2 поиск, 3 кнопка/панель обоев, 4 запас
  const VERT = `#version 300 es
in vec2 a; out vec2 v; void main(){ v=a*.5+.5; gl_Position=vec4(a,0.,1.); }`;

  // Альфа обоев — маска переднего плана: всё, что в ней белое, рисуется поверх цифр.
  const SCENES = {
  // Глянцевые складки, как на обоях iPhone.
  folds: `#version 300 es
precision highp float; in vec2 v; out vec4 o;
uniform float uT, uAspect; uniform vec3 uBase, uDeep, uBright, uGlow; uniform vec2 uTilt;
void main(){
  vec2 p=(v-.5)*vec2(uAspect,1.)*1.55; p+=uTilt*.035;
  float c=cos(-.52), s=sin(-.52); p=mat2(c,s,-s,c)*p;
  vec3 col=mix(uBase*.75,uBase*1.5,smoothstep(-1.,1.2,p.y+p.x*.25));
  col+=uGlow*.10*exp(-dot(p-vec2(.5,.75),p-vec2(.5,.75))*1.3);
  for(int i=0;i<6;i++){
    float f=float(i);
    float w=sin(p.x*(1.05+.19*f)+uT*(.13+.021*f)+f*1.93)*.235
           +sin(p.x*(2.15-.17*f)-uT*.085+f*4.1)*.085;
    float d=p.y-(w+(2.4-f)*.33);
    float lit=.55+.45*sin(p.x*1.25+f*1.35+uT*.11);
    float body=exp(d*(2.5+.25*f));
    vec3 lay=mix(uDeep*(.62+.1*f),mix(uBright,uGlow,lit*.55),body*(.32+.68*lit));
    lay+=uGlow*exp(d*30.)*.36*lit;
    col*=1.-.52*exp(-max(d,0.)*7.5);
    col=mix(col,lay,smoothstep(.0055,-.0055,d));
  }
  o=vec4(col*.86*(1.-.34*dot(v-.5,v-.5)*2.),0.);
}`,
  // Мягкое сияние: цвета медленно перетекают друг в друга.
  glow: `${HEAD}
void main(){
  vec2 p=(v-.5)*vec2(uAspect,1.)*1.5+uTilt*.05; float t=uT*.11;
  for(int i=1;i<5;i++){ float f=float(i); p+=vec2(sin(p.y*f*.9+t*1.3+f*1.7),cos(p.x*f*.8-t+f*2.3))*.34/f; }
  float a=.5+.5*sin(p.x*1.5+t), b=.5+.5*sin(p.y*1.9-t*.7+a*2.), c=.5+.5*sin((p.x+p.y)*1.3+t*.6);
  vec3 col=mix(uDeep*.7,uBase*1.5,a);
  col=mix(col,uBright*1.05,smoothstep(.25,1.,b)*.85);
  col=mix(col,uGlow,smoothstep(.62,1.,b*c)*.62);
  o=vec4(col*.88*(1.-.5*dot(v-.5,v-.5)),0.);
}`,
  // Горы в тумане: ближние хребты стоят перед часами.
  peaks: `${HEAD}
float h(float n){ return fract(sin(n*127.1)*43758.5453); }
float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(h(i),h(i+1.),f); }
float ridge(float x,float s){ float r=0.,a=.5; x+=s*17.; for(int i=0;i<6;i++){ r+=a*(1.-abs(2.*n1(x)-1.)); x=x*2.07+3.1; a*=.47; } return r; }
void main(){
  vec2 p=vec2((v.x-.5)*uAspect,v.y);
  vec3 col=mix(mix(uBright,uGlow,.45),uDeep*.8,smoothstep(.28,1.05,p.y));
  vec2 sun=vec2(.36,.66)+uTilt*.02; float sd=length(p-sun);
  col+=uGlow*(.55*exp(-sd*sd*9.)+.5*smoothstep(.075,.070,sd));
  vec2 sp=p*150., g=floor(sp); float st=fract(sin(dot(g,vec2(127.1,311.7)))*43758.5453);
  col+=smoothstep(.992,1.,st)*smoothstep(.5,.0,length(fract(sp)-.5))*smoothstep(.55,1.,p.y)*(.45+.35*sin(uT*.9+st*900.));
  float front=0.;
  for(int i=0;i<5;i++){
    float f=float(i), k=f/4.;
    float x=p.x*(1.05-.1*f)+uTilt.x*.05*(f+.5);
    float top=.60-.125*f+(ridge(x*(1.+.12*f),f+1.)-.5)*(.40-.045*f)+uTilt.y*.012*f;
    float d=p.y-top, e=1.4*fwidth(p.y)+.0008;
    vec3 lay=mix(mix(uBright,uGlow,.28)*.82,uDeep*.42,k*.92+.08);
    lay+=uGlow*.13*(1.-k)*exp(d*7.);
    lay=mix(lay,mix(uBright,uGlow,.3)*.75,.45*(1.-k)*smoothstep(.0,-.34,d));   // туман внизу хребта
    float m=smoothstep(e,-e,d);
    col=mix(col,lay,m);
    if(i>=1) front=max(front,m);
  }
  o=vec4(col*.95,front);
}`,
  // Планета: её край перекрывает низ цифр.
  planet: `${HEAD}
float h(vec2 n){ return fract(sin(dot(n,vec2(127.1,311.7)))*43758.5453); }
float n2(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 x){ float r=0.,a=.5; for(int i=0;i<5;i++){ r+=a*n2(x); x=mat2(1.6,1.2,-1.2,1.6)*x; a*=.5; } return r; }
void main(){
  vec2 p=vec2((v.x-.5)*uAspect,v.y-.5);
  vec3 col=mix(uDeep*.35,uBase*.55,fb(p*2.3+uTilt*.1)*.9);
  col+=uBright*.22*pow(fb(p*3.1+4.+uTilt*.1),3.)*3.;
  vec2 sp=(p+uTilt*.012)*170., g=floor(sp); float s=h(g);
  col+=smoothstep(.992,1.,s)*smoothstep(.55,.0,length(fract(sp)-.5))*(.65+.35*sin(uT*1.1+s*700.))*mix(vec3(1.),uGlow,.35);
  float R=1.18; vec2 c=vec2(0.,-1.12)+uTilt*.028; vec2 q=(p-c)/R; float r=length(q), e=1.5*fwidth(r);
  float m=smoothstep(1.+e,1.-e,r);
  float z=sqrt(max(1.-r*r,0.)); vec3 n=vec3(q,z);
  float light=clamp(dot(n,normalize(vec3(-.45+uTilt.x*.5,.80,.18))),0.,1.);
  vec2 m2=vec2(atan(q.x,z+.25)*2.2+uT*.006,q.y*3.);
  float cl=fb(m2*2.2+fb(m2*3.)*.9);
  vec3 body=mix(uDeep*.6,uBright*1.15,cl)*light*1.25+uGlow*pow(light,3.)*.35*cl;
  body+=uGlow*pow(1.-z,4.)*.95*(.25+light);
  col+=uGlow*exp(-max(r-1.,0.)*17.)*.62*(.35+.65*smoothstep(-.9,.9,-q.x+q.y));
  col=mix(col,body,m);
  o=vec4(col,m);
}`
  };

  const PHOTO = `#version 300 es
precision highp float; in vec2 v; out vec4 o;
uniform sampler2D uP,uM0,uM1; uniform vec2 uFit,uTilt,uPan; uniform float uMix,uCut,uDim;
void main(){
  vec2 u=(v-.5)*uFit*.985+.5+uPan+uTilt*.006*min(uFit.x,uFit.y); u.y=1.-u.y;
  float m=uCut>0.?smoothstep(.16,.46,mix(texture(uM0,u).r,texture(uM1,u).r,uMix)):0.;
  o=vec4(texture(uP,u).rgb*(1.-uDim),m);
}`;

  const BLUR = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uB; uniform vec2 uD;
void main(){ vec3 c=texture(uB,v).rgb*.1964825501;
  c+=(texture(uB,v+uD*1.411764706).rgb+texture(uB,v-uD*1.411764706).rgb)*.2969069646;
  c+=(texture(uB,v+uD*3.294117647).rgb+texture(uB,v-uD*3.294117647).rgb)*.09447039785;
  c+=(texture(uB,v+uD*5.176470588).rgb+texture(uB,v-uD*5.176470588).rgb)*.01038136208;
  o=vec4(c,1.); }`;

  const FINAL = `#version 300 es
precision highp float; in vec2 v; out vec4 o;
uniform sampler2D uBg,uBl,uA,uB; uniform vec2 uRes,uLight; uniform vec4 uS[${N}]; uniform float uR[${N}];
uniform vec4 uClock; uniform float uSwap,uShift,uMorph,uSeed,uSoft,uDepth,uSolid,uFrost,uLift,uClear; uniform vec3 uTint,uInk; uniform sampler2D uSb;
float box(vec2 p,vec4 s,float r){ vec2 q=abs(p-s.xy)-s.zw+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*h*k/6.; }
float ui(vec2 p){
  float d=box(p,uS[0],uR[0]);
  if(uS[1].z>1.) d=smin(d,box(p,uS[1],uR[1]),30.);
  d=min(d,box(p,uS[2],uR[2]));
  return smin(d,box(p,uS[3],uR[3]),18.);
}
float digits(vec2 p){
  vec2 q=clamp((p-uClock.xy)/uClock.zw*.5+.5,.002,.998);  // за краем поля расстояние растёт плавно
  // Смена минуты: правее uSwap старые цифры истончаются до нуля, и на их месте вырастают новые. Остальные едут на uShift.
  float m=clamp(uMorph,0.,1.),e=uClock.z*.14,k=p.x<uSwap?uShift*.5/uClock.z:0.;
  float a=texture(uA,vec2(q.x-k*m,q.y)).r,b=texture(uB,vec2(q.x+k*(1.-m),q.y)).r;
  float d=p.x<uSwap?mix(a,b,m):(m<.5?a+e*m:b+e*(1.-m));
  return d+max(box(p,uClock,0.),0.);
}
vec3 bg(vec2 p){
  vec2 u=p/uRes; u.y=1.-u.y; vec4 c=texture(uBg,u);
  return uSoft>0.?mix(texture(uSb,u).rgb,c.rgb,uDepth>0.?c.a:0.):c.rgb;   // размытый фон, персонаж остаётся резким
}
vec3 bl(vec2 p){ vec2 u=p/uRes; return texture(uBl,vec2(u.x,1.-u.y)).rgb; }
vec3 glass(vec2 p,float d,vec2 n,float bezel,float power,float frost,float fill,float rimW){
  float m=1.-clamp(-d/bezel,0.,1.);
  vec2 off=-n*power*m*m*m;                       // край линзы тянет картинку внутрь
  float mixF=frost*(1.-.55*m*m);
  vec3 c;
  c.r=mix(bg(p+off).r,bl(p+off).r,mixF);
  c.g=mix(bg(p+off*1.09).g,bl(p+off*1.09).g,mixF);
  c.b=mix(bg(p+off*1.18).b,bl(p+off*1.18).b,mixF);
  float lum=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(lum),c,1.22)*1.06+uTint*fill;       // чуть сочнее фона
  float a=dot(n,normalize(uLight));
  float spec=pow(abs(a),2.6)*(a>0.?1.:.62);
  float rim=smoothstep(rimW,0.,abs(d+rimW*.55));
  c+=rim*(.13+.80*spec);
  c+=exp(d/6.5)*.10*(.25+spec);
  return c;
}
void main(){
  vec2 p=vec2(v.x,1.-v.y)*uRes;
  vec3 col=bg(p);
  float px=uRes.y/float(textureSize(uBg,0).y)*0.+.75;
  // цифры часов
  float dc=digits(p), front=uDepth*texture(uBg,v).a;
  vec3 behind=col;
  col*=1.-.26*exp(-max(digits(p-vec2(0.,7.)),0.)/13.);
  if(dc<1.5&&front<.999){
    vec2 e=vec2(1.2,0.);
    vec2 n=vec2(digits(p+e.xy)-digits(p-e.xy),digits(p+e.yx)-digits(p-e.yx));
    n/=max(length(n),1e-4);
    vec3 g=glass(p,dc,n,11.,30.,.62,.19,1.25);
    // Над тёмным хватает лёгкого стекла, как на телефоне; над светлым цифры плотнее, иначе не прочесть.
    float lit=dot(bl(p),vec3(.2126,.7152,.0722));
    float body=uDepth*uLift*mix(.36,1.,smoothstep(.10,.45,lit));
    vec3 rimmed=max(g-(bl(p)*1.06+uTint*.19),0.)*body;
    g=mix(g,uInk+(g-uInk)*.10,max(uSolid,body))+rimmed*(1.-uSolid);
    // Тень персонажа на цифрах: плотная у края, мягкая дальше. По ней глаз и видит, кто впереди.
    if(uDepth*uLift>0.){
      float near=0.,far=0.;
      for(int i=0;i<14;i++){
        float a=float(i)*2.39996, r=sqrt((float(i)+.5)/14.); vec2 k=vec2(cos(a),sin(a))*r;
        near+=texture(uBg,v+(k*9.+vec2(-2.,-5.))/uRes).a; far+=texture(uBg,v+(k*34.+vec2(-7.,-16.))/uRes).a;
      }
      g*=1.-uDepth*(.42*smoothstep(0.,1.,near/14.)+.20*far/14.);
    }
    col=mix(col,g,smoothstep(px,-px,dc));
  }
  // Под персонажем цифры не пропадают: у его края он плотный, а глубже они мягко проступают,
  // светлые и с тёмным ореолом, чтобы время читалось и на белом, и на чёрном.
  if(front>.001&&uClear>0.&&dc<26.){
    float in1=0.;
    for(int i=0;i<12;i++){ float a=float(i)*2.39996, r=sqrt((float(i)+.5)/12.); in1+=texture(uBg,v+vec2(cos(a),sin(a))*r*30./uRes).a; }
    float deep=smoothstep(.62,1.,in1/12.), k=uClear*mix(.10,1.,deep);
    float fill=smoothstep(px,-px,dc), line=smoothstep(2.2,.4,abs(dc+1.2));
    behind*=1.-.62*k*exp(-max(dc,0.)/9.)*(1.-fill);
    vec3 ink=mix(uInk,vec3(1.),.35);
    behind=mix(behind,ink,fill*k*.60);
    behind=mix(behind,ink,line*k*.55);
  }
  col=mix(col,behind,front);
  // панели
  float d=ui(p);
  if(d<90.) col*=1.-.30*exp(-max(ui(p-vec2(0.,9.)),0.)/20.);
  if(d<1.5){
    vec2 e=vec2(.8,0.);
    vec2 n=vec2(ui(p+e.xy)-ui(p-e.xy),ui(p+e.yx)-ui(p-e.yx));
    n/=max(length(n),1e-4);
    vec3 g=glass(p,d,n,24.,46.,uFrost,.075,1.35);
    col=mix(col,g,smoothstep(px,-px,d));
  }
  float r=fract(sin(dot(gl_FragCoord.xy+uSeed,vec2(12.9898,78.233)))*43758.5453);
  o=vec4(col+(r-.5)/200.,1.);
}`;

  const hex = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 1));

  class Glass {
    constructor(canvas) {
      const gl = this.gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
      if (!gl) throw new Error("no webgl2");
      this.canvas = canvas;
      this.half = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float");
      this.prog = { photo: this.program(PHOTO), blur: this.program(BLUR), final: this.program(FINAL) };
      this.scenes = {};
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.sdf = [this.texture(), this.texture()];
      this.photo = null; this.scene = "folds"; this.soft = 0;
      this.masks = [this.texture(), this.texture()]; this.cut = false; this.mix = 0;
    }
    sceneProgram(id) { return this.scenes[id] ||= this.program(SCENES[id] || SCENES.folds); }
    program(frag) {
      const gl = this.gl, p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.bindAttribLocation(p, 0, "a");
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const n = gl.getActiveUniform(p, i).name;
        u[n.replace("[0]", "")] = gl.getUniformLocation(p, n);
      }
      return { p, u };
    }
    texture() {
      const gl = this.gl, t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
      return t;
    }
    target(old, w, h) {
      const gl = this.gl;
      if (old) { gl.deleteTexture(old.t); gl.deleteFramebuffer(old.f); }
      const t = this.texture(), f = gl.createFramebuffer();
      if (this.half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return { t, f, w, h };
    }
    resize(w, h, dpr) {
      if (this.w === w && this.h === h && this.canvas.width === Math.round(w * dpr)) return;
      this.w = w; this.h = h;
      this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
      this.sizeScene();
      const sw = Math.max(64, Math.round(w / 5)), sh = Math.max(64, Math.round(h / 5));
      this.b1 = this.target(this.b1, sw, sh); this.b2 = this.target(this.b2, sw, sh);
    }
    sizeScene() { // картинке и горам нужен полный размер, мягким обоям хватает половины
      const k = this.photo || this.scene === "peaks" || this.scene === "planet" ? 1 : .5;
      const w = Math.round(this.canvas.width * k), h = Math.round(this.canvas.height * k);
      if (!this.bg || this.bg.w !== w || this.bg.h !== h) this.bg = this.target(this.bg, w, h);
      if (this.soft > 0) {
        const sw = Math.round(this.canvas.width / 2), sh = Math.round(this.canvas.height / 2);
        if (!this.s1 || this.s1.w !== sw || this.s1.h !== sh) { this.s1 = this.target(this.s1, sw, sh); this.s2 = this.target(this.s2, sw, sh); }
      }
    }
    setScene(id) { this.scene = id; if (this.w) this.sizeScene(); }
    setSoft(x) { this.soft = x; if (this.w) this.sizeScene(); }
    // source: ImageBitmap, VideoFrame или <video>. Кадры того же размера только обновляют текстуру.
    setPhoto(source, w, h) {
      const gl = this.gl;
      if (!source) { if (this.photo) gl.deleteTexture(this.photo.t); this.photo = null; this.cut = false; if (this.w) this.sizeScene(); return; }
      gl.activeTexture(gl.TEXTURE0);
      if (this.photo && this.photo.w === w && this.photo.h === h) {
        gl.bindTexture(gl.TEXTURE_2D, this.photo.t);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
        return;
      }
      if (this.photo) gl.deleteTexture(this.photo.t);
      const t = this.texture();
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
      this.photo = { t, w, h };
      if (this.w) this.sizeScene();
    }
    setMask(i, data, w, h) {
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.masks[i]);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, data);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    }
    // Доля картинки, видимая на экране, по ширине и высоте.
    fit(zoom) {
      const a = this.w / this.h, b = this.photo.w / this.photo.h;
      return [(a > b ? 1 : a / b) / zoom, (a > b ? b / a : 1) / zoom];
    }
    paintScene(id, colors, target, time, tilt) {
      const gl = this.gl, u = this.pass(this.sceneProgram(id), target, {});
      gl.uniform1f(u.uT, time); gl.uniform1f(u.uAspect, target.w / target.h);
      for (const k of ["Base", "Deep", "Bright", "Glow"]) gl.uniform3fv(u["u" + k], colors[k]);
      gl.uniform2f(u.uTilt, tilt[0], tilt[1]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // Маленькая картинка обоев для панели.
    preview(id, colors, w, h) {
      const gl = this.gl, t = gl.createTexture(), f = gl.createFramebuffer(), px = new Uint8ClampedArray(w * h * 4);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      this.paintScene(id, colors, { t, f, w, h }, 60, [0, 0]);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.deleteFramebuffer(f); gl.deleteTexture(t);
      const out = new ImageData(w, h);
      for (let y = 0; y < h; y++) out.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      for (let i = 3; i < out.data.length; i += 4) out.data[i] = 255;
      return out;
    }
    setDigits(slot, data, w, h) {
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.sdf[slot]);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, data);
    }
    pass(prog, target, tex) {
      const gl = this.gl;
      gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.f : null);
      gl.viewport(0, 0, target ? target.w : this.canvas.width, target ? target.h : this.canvas.height);
      gl.useProgram(prog.p);
      Object.entries(tex).forEach(([name, t], i) => {
        gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(prog.u[name], i);
      });
      return prog.u;
    }
    draw(s) {
      const gl = this.gl, go = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
      let u;
      if (this.photo) {
        u = this.pass(this.prog.photo, this.bg, { uP: this.photo.t, uM0: this.masks[0], uM1: this.masks[1] });
        const [fx, fy] = this.fit(s.zoom);
        gl.uniform2f(u.uFit, fx, fy);
        gl.uniform2f(u.uPan, s.pan[0] * (1 - fx) / 2, -s.pan[1] * (1 - fy) / 2);
        gl.uniform1f(u.uMix, this.mix); gl.uniform1f(u.uCut, this.cut ? 1 : 0); gl.uniform1f(u.uDim, s.dim);
        gl.uniform2f(u.uTilt, s.tilt[0], s.tilt[1]);
        go();
      } else this.paintScene(this.scene, s.colors, this.bg, s.time, s.tilt);
      if (this.soft > 0) {
        let src = this.bg;
        for (const step of [.5, 1.1, 2]) {
          const d = step * this.soft * 3 * this.s1.h / 720;
          u = this.pass(this.prog.blur, this.s2, { uB: src.t }); gl.uniform2f(u.uD, d / this.s1.w, 0); go();
          u = this.pass(this.prog.blur, this.s1, { uB: this.s2.t }); gl.uniform2f(u.uD, 0, d / this.s1.h); go();
          src = this.s1;
        }
      }
      let from = this.soft > 0 ? this.s1 : this.bg;
      for (const step of [1.0, 2.0, 3.4]) {
        u = this.pass(this.prog.blur, this.b2, { uB: from.t }); gl.uniform2f(u.uD, step / this.b1.w, 0); go();
        u = this.pass(this.prog.blur, this.b1, { uB: this.b2.t }); gl.uniform2f(u.uD, 0, step / this.b1.h); go();
        from = this.b1;
      }
      u = this.pass(this.prog.final, null, { uBg: this.bg.t, uBl: this.b1.t, uA: this.sdf[0], uB: this.sdf[1], uSb: this.soft > 0 ? this.s1.t : this.b1.t });
      gl.uniform2f(u.uRes, this.w, this.h);
      gl.uniform2f(u.uLight, s.light[0], s.light[1]);
      gl.uniform4fv(u.uS, s.shapes); gl.uniform1fv(u.uR, s.radii);
      gl.uniform4fv(u.uClock, s.clock); gl.uniform1f(u.uSwap, s.swap); gl.uniform1f(u.uShift, s.shift || 0);
      gl.uniform1f(u.uMorph, s.morph); gl.uniform1f(u.uSeed, (s.time * 60) % 97);
      gl.uniform3fv(u.uTint, s.tint); gl.uniform3fv(u.uInk, s.ink);
      gl.uniform1f(u.uSoft, this.soft); gl.uniform1f(u.uDepth, s.depth); gl.uniform1f(u.uSolid, s.solid); gl.uniform1f(u.uLift, this.photo ? .7 : .25); gl.uniform1f(u.uClear, s.clear); gl.uniform1f(u.uFrost, s.frost);
      go();
    }
  }

  // Точное расстояние до края цифр (алгоритм Фельценшвальба, как в tiny-sdf).
  const INF = 1e20;
  function edt(grid, w, h) {
    const n = Math.max(w, h), f = new Float64Array(n), v = new Uint16Array(n), z = new Float64Array(n + 1);
    const line = (start, stride, len) => {
      v[0] = 0; z[0] = -INF; z[1] = INF; f[0] = grid[start];
      for (let q = 1, k = 0, s = 0; q < len; q++) {
        f[q] = grid[start + q * stride];
        const q2 = q * q;
        do { const r = v[k]; s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
        k++; v[k] = q; z[k] = s; z[k + 1] = INF;
      }
      for (let q = 0, k = 0; q < len; q++) {
        while (z[k + 1] < q) k++;
        const r = v[k];
        grid[start + q * stride] = f[r] + (q - r) * (q - r);
      }
    };
    for (let x = 0; x < w; x++) line(x, w, h);
    for (let y = 0; y < h; y++) line(y * w, 1, w);
  }
  // Цифры, которые можно тянуть: стойки прямые, концы срезаны, круглятся только верх и низ.
  // w и h: размер цифры, T: толщина линии. Дуги при любой высоте одни и те же, растут лишь прямые части.
  function stretchy(x, c, X, Y, w, h, T) {
    const t = T / 2, a = t, b = w - t, r = (b - a) / 2, mid = h * .489, hook = h * .295, tail = h * .712, bot = h - t;
    const line = f => { x.beginPath(); f(); x.stroke(); }, fill = p => { x.beginPath(); p.forEach(([px, py], i) => i ? x.lineTo(px, py) : x.moveTo(px, py)); x.closePath(); x.fill(); };
    const loop = (y0, y1) => line(() => x.roundRect(a, y0, b - a, y1 - y0, Math.min(r, (y1 - y0) / 2)));
    const over = y => x.arc(a + r, y, r, Math.PI, 0), under = y => x.arc(a + r, y, r, 0, Math.PI);
    x.save(); x.translate(X, Y); x.beginPath(); x.rect(0, 0, w, h); x.clip(); x.lineWidth = T; x.lineCap = "butt"; x.lineJoin = "miter";
    if (c === "0") loop(t, bot);
    else if (c === "1") { const s = w - T; fill([[0, T * 1.06], [s, 0], [w, 0], [w, h], [s, h], [s, T * 1.08], [0, T * 2.06]]); }
    else if (c === "2") {
      // Диагональ упирается левым краем ровно в угол подошвы.
      const k = h * .47, y1 = t + r, foot = h - T, xk = w * .69; let dx = 0;
      for (let i = 0; i < 12; i++) dx = (xk - t * Math.hypot(1, dx)) / (foot - k);
      const c1 = Math.max(y1, h * .30), c2 = Math.max(y1, h * .35);
      x.save(); x.beginPath(); x.rect(0, 0, w, foot + .5); x.clip();
      line(() => { x.moveTo(a, hook); x.lineTo(a, y1); over(y1); x.bezierCurveTo(b, c1, xk + dx * (k - c2), c2, xk, k); x.lineTo(xk - dx * (h + T - k), h + T); });
      x.restore();
      x.fillRect(0, h - T, w, T);
    }
    else if (c === "3") {
      const q = Math.min(r, (mid - t) / 2);
      line(() => { x.moveTo(a, hook); x.lineTo(a, t + r); over(t + r); x.lineTo(b, mid - q); x.arc(b - q, mid - q, q, 0, Math.PI / 2); x.lineTo(w * .31, mid); });
      line(() => { x.moveTo(b - q, mid); x.arc(b - q, mid + q, q, -Math.PI / 2, 0); x.lineTo(b, bot - r); under(bot - r); x.lineTo(a, tail); });
    }
    else if (c === "4") {
      const s1 = w - T * .55, s0 = s1 - T, y2 = h * .80, y1 = y2 - T, yl = y1 - T * .1, xt = s0 - T * .12, dy = yl, off = T * Math.hypot(xt, dy) / dy, at = y => xt * (1 - y / yl) + off;
      x.fillRect(s0, 0, T, h); x.fillRect(0, y1, w, T);
      fill([[0, y2], [0, yl], [xt, 0], [s0 + 1, 0], [s0 + 1, Math.max(0, yl * (1 - (s0 - off) / xt))], [at(y1), y1], [at(y1), y2]]);
    }
    else if (c === "5") { const m = h * .385 + t; x.fillRect(0, 0, w * .95, T); x.fillRect(0, 0, T, m + r * 1.02); line(() => { x.moveTo(a, m + r); over(m + r); x.lineTo(b, bot - r); under(bot - r); x.lineTo(a, tail); }); }
    else if (c === "6" || c === "9") {
      if (c === "6") { x.translate(w, h); x.rotate(Math.PI); }
      loop(t, h * .602); line(() => { x.moveTo(b, t + r); x.lineTo(b, bot - r); under(bot - r); x.lineTo(a, tail); });
    }
    else if (c === "7") { x.fillRect(0, 0, w, T); line(() => { x.moveTo(b, 0); x.lineTo(b, T); x.bezierCurveTo(b, h * .32, w * .58, h * .5, w * .42, h + 2); }); }
    else if (c === "8") { loop(t, mid); loop(mid, bot); }
    x.restore();
  }
  // tall: во сколько раз цифры выше обычных. light: тот же шрифт тоньше или сколько срезать с краёв. Тонкое растягиваем, а толщину
  // возвращаем полем расстояний, поэтому линии остаются ровными, а не жиреют по высоте.
  function textField(text, w, h, font, scale, spacing = "-0.035em", tall = 1, light = null) {
    let grown = 0, soft = 0;
    const W = Math.round(w * scale), H = Math.round(h * scale);
    const c = new OffscreenCanvas(W, H), x = c.getContext("2d", { willReadFrequently: true });
    x.scale(scale, scale); x.font = font; x.textAlign = "center"; x.textBaseline = "alphabetic"; x.letterSpacing = spacing;
    const of = s => { const m = x.measureText(s), l = m.actualBoundingBoxLeft, r = m.actualBoundingBoxRight; return { mid: (r - l) / 2, ink: r + l, cap: m.actualBoundingBoxAscent, step: m.width }; };
    x.textAlign = "left";
    const cap = of("0").cap, start = w / 2 - of(text).step / 2, chars = [...text].map((c, n) => ({ c, at: start + (n ? of(text.slice(0, n)).step : 0), ...of(c) }));
    // Двоеточие стоит ровно посередине цифр при любой высоте. Точка, как на айфоне, лежит на их нижней линии.
    const dots = (cx, d) => { for (const y of text.includes(".") ? [cap * tall / 2 - d / 2] : [-1, 1].map(s => s * cap * (.27 + .15 * (tall - 1)))) { x.beginPath(); x.arc(cx, h / 2 + y, d / 2, 0, 7); x.fill(); } };
    const mark = c => c === ":" || c === ".";
    if (tall <= 1.001) for (const { c, at, mid } of chars) { if (mark(c)) dots(at + mid, of(".").ink); else x.fillText(c, at, h / 2 + cap / 2); }
    else if (light === "stretchy") {
      const em = cap / .727, T = of("I").ink * (.92 + .16 * Math.min(1, (tall - 1) / .6)), wide = Math.max(.58 * em, T * 2.7), gap = Math.max(.075 * em, wide * .15);
      const D = of(".").ink, high = cap * tall, y = (h - high) / 2; let at = 0;
      for (const c of chars) { c.mid = 0; c.ink = mark(c.c) ? T * 1.05 : c.c === "1" ? T * 2.17 : wide; c.at = at; at += c.ink + gap; }
      const left = w / 2 - (at - gap) / 2; soft = T * .13;
      for (const c of chars) {
        const x0 = left + c.at; c.at = x0 + c.ink / 2;
        if (!mark(c.c)) stretchy(x, c.c, x0, y, c.ink, high, T);
        else dots(c.at, D);
      }
    }
    else {
      const bar = of("I").ink, D = of(".").ink, trim = light > 0 ? light : 0; if (!trim) x.font = light;
      const grow = trim || Math.max(0, (bar - of("I").ink) / 2), low = of("0").cap, deep = (cap * tall - grow * 2) / (low - trim * 2);
      for (const { c, at, mid, ink } of chars) {
        const cx = at + mid;
        if (mark(c)) { dots(cx, Math.max(2, D - grow * 2)); continue; } // точки круглые при любой высоте
        const t = of(c); x.save(); x.translate(cx, h / 2); x.scale((ink - grow * 2) / (t.ink - trim * 2), deep);
        x.fillText(c, -t.mid, low / 2);
        if (trim) { x.globalCompositeOperation = "destination-out"; x.lineWidth = trim * 2; x.lineJoin = "round"; x.strokeText(c, -t.mid, low / 2); }
        x.restore(); grown = grow;
      }
    }
    const a = x.getImageData(0, 0, W, H).data, n = W * H;
    const out = new Float64Array(n), inn = new Float64Array(n), r = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const v = a[i * 4 + 3] / 255;
      if (v === 0) { out[i] = INF; inn[i] = 0; }
      else if (v === 1) { out[i] = 0; inn[i] = INF; }
      else { const d = .5 - v; out[i] = d > 0 ? d * d : 0; inn[i] = d < 0 ? d * d : 0; }
    }
    edt(out, W, H); edt(inn, W, H);
    for (let i = 0; i < n; i++) r[i] = Math.max(-200, Math.min(400, (Math.sqrt(out[i]) - Math.sqrt(inn[i])) / scale - grown));
    if (soft) { // уголки срезов чуть смягчаем: стираем край на soft и наращиваем обратно
      const near = new Float64Array(n), s = soft * scale;
      for (let i = 0; i < n; i++) { const v = .5 - r[i] * scale - s; near[i] = v >= 1 ? 0 : v <= 0 ? INF : (.5 - v > 0 ? (.5 - v) ** 2 : 0); }
      edt(near, W, H);
      for (let i = 0; i < n; i++) if (r[i] > -soft - 1) { const v = Math.min(400, Math.sqrt(near[i]) / scale - soft), k = Math.max(0, Math.min(1, ((v - r[i]) * scale - .5) / .8)); r[i] += (v - r[i]) * k; }
    }
    // Где между цифрами проходит граница: по ней меняем только новые.
    const edges = chars.map((c, n) => { const left = c.at + c.mid - c.ink / 2, p = chars[n - 1]; return p ? (left + p.at + p.mid + p.ink / 2) / 2 : 0; });
    return { data: r, w: W, h: H, edges, from: chars[0].at };
  }
  window.Glass = Glass; window.textField = textField; window.hexColor = hex; window.SHAPES = N;
})();
