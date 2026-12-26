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
uniform vec4 uClock; uniform float uMorph,uSeed,uSoft,uDepth,uSolid,uFrost,uLift,uClear,uGrow; uniform vec3 uTint,uInk; uniform sampler2D uSb;
float box(vec2 p,vec4 s,float r){ vec2 q=abs(p-s.xy)-s.zw+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*h*k/6.; }
float ui(vec2 p){ return uS[2].z>1.?box(p,uS[2],uR[2]):1e4; }
float words(vec2 p){
  vec2 q=clamp((p-uClock.xy)/uClock.zw*.5+.5,.002,.998);
  return mix(texture(uA,q).r,texture(uB,q).r,uMorph)+max(box(p,uClock,0.),0.)+uGrow;
}
// Кнопки и капля под курсором: на сайте они сливаются с буквами в одно стекло.
float drops(vec2 p){
  float d=uS[0].z>1.?box(p,uS[0],uR[0]):1e4;
  if(uS[3].z>1.) d=smin(d,box(p,uS[3],uR[3]),22.);
  if(uS[1].z>1.) d=smin(d,box(p,uS[1],uR[1]),34.);
  return d;
}
float digits(vec2 p){ return smin(words(p),drops(p),58.); }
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
  float r=fract(sin(dot(gl_FragCoord.xy+uSeed,vec2(12.9898,78.233)))*43758.5453);
  // Вдали от стекла считать нечего: так большая часть экрана почти бесплатна.
  if(box(p,uClock,0.)>95.&&drops(p)>95.&&ui(p)>95.){ o=vec4(col+(r-.5)/200.,1.); return; }
  float px=uRes.y/float(textureSize(uBg,0).y)*0.+.75;
  // цифры часов
  float dc=digits(p), front=uDepth*texture(uBg,v).a;
  vec3 behind=col;
  col*=1.-.26*exp(-max(digits(p-vec2(0.,7.)),0.)/13.);
  if(dc<1.5&&front<.999){
    vec2 e=vec2(1.2,0.);
    vec2 n=vec2(digits(p+e.xy)-digits(p-e.xy),digits(p+e.yx)-digits(p-e.yx));
    n/=max(length(n),1e-4);
    float w=smoothstep(-16.,16.,words(p)-drops(p)); vec3 g=glass(p,dc,n,mix(13.,24.,w),mix(34.,52.,w),mix(.80,.62,w),mix(.36,.10,w),1.5);
    g=mix(g,uInk+(g-uInk)*.10,max(uSolid,uDepth*uLift));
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
  o=vec4(col+(r-.5)/200.,1.);
}`;

  const hex = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 1));

  class Glass {
    // Шейдеры собираются в фоне: страница при этом не замирает.
    static async create(canvas, scene) {
      const g = new Glass(canvas), ext = g.gl.getExtension("KHR_parallel_shader_compile");
      if (scene) g.scenes[scene] = g.program(SCENES[scene]);
      const all = [...Object.values(g.prog), ...Object.values(g.scenes)];
      if (ext) while (!all.every(x => g.gl.getProgramParameter(x.p, ext.COMPLETION_STATUS_KHR))) await new Promise(r => setTimeout(r, 12));
      all.forEach(x => g.check(x)); return g;
    }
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
    sceneProgram(id) { return this.scenes[id] ||= this.check(this.program(SCENES[id] || SCENES.folds)); }
    program(frag) {
      const gl = this.gl, p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        gl.attachShader(p, s);
      }
      gl.bindAttribLocation(p, 0, "a");
      gl.linkProgram(p);
      return { p, u: null };
    }
    check(x) {
      const gl = this.gl, p = x.p;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const n = gl.getActiveUniform(p, i).name;
        u[n.replace("[0]", "")] = gl.getUniformLocation(p, n);
      }
      x.u = u; return x;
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
      gl.uniform4fv(u.uClock, s.clock);
      gl.uniform1f(u.uMorph, s.morph); gl.uniform1f(u.uSeed, (s.time * 60) % 97);
      gl.uniform3fv(u.uTint, s.tint); gl.uniform3fv(u.uInk, s.ink);
      gl.uniform1f(u.uSoft, this.soft); gl.uniform1f(u.uDepth, s.depth); gl.uniform1f(u.uSolid, s.solid); gl.uniform1f(u.uLift, this.photo ? .7 : .25); gl.uniform1f(u.uClear, s.clear); gl.uniform1f(u.uFrost, s.frost); gl.uniform1f(u.uGrow, s.grow || 0);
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
  function textField(text, w, h, font, scale, spacing = "-0.035em") {
    const W = Math.round(w * scale), H = Math.round(h * scale);
    const c = new OffscreenCanvas(W, H), x = c.getContext("2d", { willReadFrequently: true });
    x.scale(scale, scale); x.font = font; x.textAlign = "center"; x.textBaseline = "alphabetic"; x.letterSpacing = spacing;
    const m = x.measureText("0");
    const cap = m.actualBoundingBoxAscent, at = text.indexOf(":");
    if (at < 0) x.fillText(text, w / 2, h / 2 + cap / 2);
    else { // точки часов стоят ровно посередине цифр
      const full = x.measureText(text).width, left = w / 2 - full / 2, dot = x.measureText("."), r = (dot.actualBoundingBoxLeft + dot.actualBoundingBoxRight) / 2;
      const from = x.measureText(text.slice(0, at)).width, to = x.measureText(text.slice(0, at + 1)).width; x.textAlign = "left";
      x.fillText(text.slice(0, at), left, h / 2 + cap / 2); x.fillText(text.slice(at + 1), left + to, h / 2 + cap / 2);
      for (const side of [-1, 1]) { x.beginPath(); x.arc(left + (from + to) / 2, h / 2 + side * cap * .27, r, 0, 7); x.fill(); }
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
    for (let i = 0; i < n; i++) r[i] = Math.max(-200, Math.min(400, (Math.sqrt(out[i]) - Math.sqrt(inn[i])) / scale));
    return { data: r, w: W, h: H };
  }
  window.Glass = Glass; window.textField = textField; window.hexColor = hex; window.SHAPES = N;
})();
