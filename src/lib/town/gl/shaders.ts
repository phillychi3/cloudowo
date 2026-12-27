export const MAX_LIGHTS = 16;
export const FLICKERS = 8;

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
`;

const NOISE = `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
// 整數座標專用：h21 在整數上會排出弧線
float ih(ivec2 p){ uint h=uint(p.x)*0x9E3779B1u^uint(p.y)*0x85EBCA77u; h^=h>>15; h*=0x2C1B3C6Du; h^=h>>12; h*=0x297A2D39u; h^=h>>15; return float(h>>8)/16777216.; }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
	return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=.5; } return s; }
`;

const LOOK = `
uniform vec3 uSkyTop,uSkyLow,uSunCol,uSunDir,uAmbUp,uAmbDown,uFogCol;
uniform float uFogDen,uTime,uStars,uSeed,uIndoor,uWet,uRain,uWind;
uniform vec3 uEye;
`;

const SHADOW = `
uniform mat4 uShadowVP; uniform sampler2DShadow uShadow;
float shadowAt(vec3 p){
	vec3 q=(uShadowVP*vec4(p,1.)).xyz*.5+.5;
	if(any(lessThan(q,vec3(0)))||any(greaterThan(q,vec3(1)))) return 1.;
	return texture(uShadow,q);
}
`;

const LIGHTS = `
uniform vec4 uLP[${MAX_LIGHTS}]; uniform vec3 uLC[${MAX_LIGHTS}]; uniform int uLN;
`;

export const SCENE_VS = `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor;
layout(location=2) in vec4 aCol; layout(location=3) in uvec4 aMat; layout(location=4) in vec2 aUv;
uniform mat4 uVP,uModel; uniform float uMirror,uTime,uWind;
out vec3 vP,vN; out vec4 vC; out vec2 vUv; flat out uvec4 vM;
void main(){
	vec4 w=uModel*vec4(aPos,1.);
	// 草葉隨風擺，越高擺得越多
	if(aMat.x==12u){ float g=sin(uTime*(1.4+abs(uWind)*2.)+w.x*.7+w.z)*.6+sin(uTime*3.1+w.x*1.9)*.25;
		w.x+=(uWind*.7+g*(.15+abs(uWind)*.7))*min(max(w.y,0.)*.12,.2); }
	vP=w.xyz; vN=mat3(uModel)*aNor; vC=aCol; vM=aMat; vUv=aUv;
	if(uMirror>.5) w.y=-w.y;
	gl_Position=uVP*w;
}`;

export const SCENE_FS = `${HEAD}${NOISE}${LOOK}${SHADOW}${LIGHTS}
in vec3 vP,vN; in vec4 vC; in vec2 vUv; flat in uvec4 vM;
uniform float uMirror,uWear; uniform float uFlick[${FLICKERS}];
uniform sampler2D uAtlas,uScreen,uRefl; uniform vec2 uRes;
out vec4 o;

// 依法線把世界座標攤平成牆面座標
vec2 flat2(vec3 p,vec3 n){ vec3 a=abs(n); return a.y>.7?p.xz:(a.x>a.z?p.zy:p.xy); }

// 雨滴打在水面的圈，回傳推開倒影的方向和亮度
vec3 rings(vec2 p){ vec3 r=vec3(0); for(int i=0;i<2;i++){ vec2 q=p/(.62+.3*float(i))+float(i)*7.3; vec2 id=floor(q); float h=ih(ivec2(id)*2+i);
		float k=uTime*(1.1+h*.5)+h*9.; float ph=fract(k); float n=ih(ivec2(id)*2+ivec2(int(floor(k))*131,i)); if(n>.15+.5*uRain) continue;
		vec2 d=fract(q)-.5-(vec2(h,fract(n*57.))-.5)*.3; float l=length(d); float a=smoothstep(.09,.0,abs(l-ph*.36))*(1.-ph);
		r+=vec3(d/max(l,.01)*a,a); }
	return r; }

void main(){
	if(uMirror>.5&&vP.y<.03) discard;
	vec3 N=normalize(vN); vec3 V=normalize(uEye-vP); if(uMirror>.5) V.y=-V.y;
	if(dot(N,V)<0.) N=-N;
	vec3 c=pow(vC.rgb,vec3(2.2)); float gloss=float(vM.y)/255.; float emit=vC.a; int k=int(vM.x);
	vec2 q=flat2(vP,N); float wall=1.-abs(N.y);
	float grime=fbm(q*vec2(.9,.35)+3.7); float fine=vnoise(q*7.);
	float streak=vnoise(vec2(q.x*5.,q.y*.45));
	vec3 add=vec3(0); float puddle=0.;

	if(k==1){ // 混凝土：板縫、水痕、剝落
		c*=.78+.4*grime; c*=1.-.45*uWear*wall*smoothstep(.55,.9,streak);
		vec2 s=fract(q/vec2(2.4,1.55)); c*=1.-.28*step(min(s.x*2.4,s.y*1.55),.035);
		c=mix(c,vec3(.10,.075,.06),uWear*.55*smoothstep(.62,.7,fbm(q*.8+9.)));
		c*=.93+.14*fine;
	} else if(k==2){ // 磚
		vec2 b=q/vec2(.52,.2); b.x+=.5*mod(floor(b.y),2.); vec2 f=fract(b);
		float mortar=step(f.x,.07)+step(f.y,.16); float id=h21(floor(b));
		c*=.65+.6*id; c=mix(c,c*.35,clamp(mortar,0.,1.)); c*=1.-.4*uWear*smoothstep(.5,.85,grime);
	} else if(k==3){ // 浪板與鐵捲門
		float r=abs(N.y)>.35?q.x:(vM.y>127u?q.y:q.x);
		c*=.62+.5*(.5+.5*sin(r*28.)); c=mix(c,vec3(.17,.065,.025),uWear*.85*smoothstep(.5,.68,fbm(q*1.3+5.)));
	} else if(k==4){ // 木板
		float id=floor(q.y*4.5); c*=.7+.45*h21(vec2(id,floor(q.x*.4+id*.37)));
		c*=.82+.3*vnoise(vec2(q.x*2.,q.y*26.)); c*=1.-.5*step(fract(q.y*4.5),.09);
	} else if(k==5){ // 柏油路：裂縫、標線、積水
		c*=.7+.5*fbm(vP.xz*2.2); c*=.88+.24*h21(floor(vP.xz*14.));
		float cr=abs(vnoise(vP.xz*.55+2.)-.5); c*=1.-.6*uWear*smoothstep(.016,.0,cr);
		float dash=step(fract(vP.x/3.6),.55)*step(abs(vP.z-3.1),.09); float edge=step(abs(vP.z+1.55),.06);
		c=mix(c,vec3(.42,.40,.33),clamp(dash+edge,0.,1.)*(1.-uWear*smoothstep(.38,.6,fbm(vP.xz*1.7+30.)))*.8);
		puddle=smoothstep(.54-.13*uWet,.60-.08*uWet,fbm(vP.xz*vec2(.26,.5)+11.)); c*=1.-.45*puddle; gloss=.35;
	} else if(k==6){ // 玻璃
		gloss=.9; float g=smoothstep(.3,.34,fract((vP.x+vP.y*.7)*.45))*smoothstep(.62,.58,fract((vP.x+vP.y*.7)*.45));
		c+=uSkyLow*(.05+.09*g);
	} else if(k==7){ // 遠景大樓的窗，全靠貼圖
		if(wall>.5){ vec2 w=q/vec2(1.5,1.9); vec2 f=fract(w); float win=step(.28,f.x)*step(f.x,.74)*step(.3,f.y)*step(f.y,.78)*(1.-.8*step(abs(f.x-.51),.04));
			float id=h21(floor(w)+floor(vP.z*.1)); c*=1.-.6*win; 
			float lit=step(mix(.55,.975,uWear),id); add+=win*lit*mix(vec3(1.,.56,.22),vec3(.4,.8,1.),step(.86,h21(floor(w)+7.)))*(.16+.2*id)*mix(1.,.45,uWear); }
		c*=.8+.35*grime;
	} else if(k==8){ vec4 t=texture(uAtlas,vUv); vec3 tc=pow(t.rgb,vec3(2.2)); c=tc*mix(1.,.55+.6*grime,uWear); add+=tc*emit*2.3*uFlick[int(vM.z)]; emit=0.;
	} else if(k==9){ // CRT：掃描線、滾動條、邊角暗
		vec2 u=vUv; vec2 e=u-.5; u+=e*dot(e,e)*.06; vec3 t=pow(texture(uScreen,u).rgb,vec3(2.2));
		float roll=smoothstep(.0,.08,fract(u.y+uTime*.13))*.18+.82; 
		add+=t*2.1*emit*(.82+.18*sin(u.y*620.))*roll*(1.-1.1*dot(e,e))*uFlick[int(vM.z)]; c=vec3(.01); emit=0.; gloss=0.;
	} else if(k==10){ // 小口磚外牆
		vec2 f=fract(q/vec2(.3,.16)); c*=.8+.3*h21(floor(q/vec2(.3,.16))); c*=1.-.3*step(min(f.x*.3,f.y*.16),.022);
		c*=1.-.6*uWear*wall*smoothstep(.45,.85,streak); c=mix(c,vec3(.13,.11,.10),uWear*smoothstep(.6,.64,fbm(q*.9+21.)));
	} else if(k==11){ c*=.8+.3*fine; c=mix(c,vec3(.19,.07,.028),uWear*.8*smoothstep(.48,.7,fbm(q*2.+1.))); gloss=max(gloss,.35);
	} else if(k==12){ if(vM.y>127u){ gloss=0.; float lf=h21(floor(vP.xy*11.)+floor(vP.z*11.)); if(1.-max(dot(N,V),0.)>.35+.75*lf) discard; }
		c*=.5+1.*h21(floor(vP.xy*11.)+floor(vP.z*11.)); 
	} else if(k==13){ vec2 f=fract(vP.xz/vec2(.8,.8)); c*=.8+.35*h21(floor(vP.xz/.8)); c*=1.-.35*step(min(f.x,f.y),.06); c*=.75+.45*grime;
		puddle=(.55+.3*uWet)*smoothstep(.58-.14*uWet,.62-.08*uWet,fbm(vP.xz*vec2(.4,.8)+40.)); gloss=.25;
	} else if(k==14){ float rim=pow(1.-clamp(dot(N,V),0.,1.),2.5); add+=c*rim*uAmbUp*2.2; c*=.94+.1*fine;
	} else if(k==15){ c=mix(vec3(.62,.36,.03),vec3(.015),step(.5,fract((q.x+q.y)*1.1))); c*=1.-.6*uWear*grime; }

	// 淋濕的表面變深、變亮滑
	if(k!=8&&k!=9){ float w=uWet*(.35+.65*max(N.y,0.)); c*=1.-.32*w; gloss=max(gloss,.5*w); }

	vec3 amb=mix(uAmbDown,uAmbUp,N.y*.5+.5);
	float sh=shadowAt(vP+N*.06);
	vec3 L=amb+uSunCol*max(dot(N,uSunDir),0.)*sh;
	vec3 spec=uSunCol*sh*pow(max(dot(N,normalize(uSunDir+V)),0.),40.)*gloss;
	for(int i=0;i<uLN;i++){
		vec3 d=uLP[i].xyz-vP; float r2=dot(d,d); float R=uLP[i].w; float a=clamp(1.-r2*r2/(R*R*R*R),0.,1.);
		if(a<=0.) continue; d*=inversesqrt(r2); a=a*a/(r2+.35);
		L+=uLC[i]*a*(max(dot(N,d),0.)*.88+.12); spec+=uLC[i]*a*pow(max(dot(N,normalize(d+V)),0.),36.)*gloss*1.4;
	}
	vec3 col=c*L+spec*.6+add+pow(vC.rgb,vec3(2.2))*emit*3.2*uFlick[int(vM.z)];

	if(puddle+gloss>0.&&uMirror<.5&&(k==5||k==13)){
		vec2 uv=gl_FragCoord.xy/uRes; vec2 rip=(vec2(vnoise(vP.xz*6.+uTime*.6),vnoise(vP.xz*6.-uTime*.5+9.))-.5);
		vec2 push=vec2(0); if(uRain>0.){ vec3 g=rings(vP.xz)*min(1.,uRain*2.)*max(puddle,.35*uWet); push=g.xy*vec2(.006,.012); col+=(uAmbUp*.6+uFogCol*.2)*g.z; }
		vec3 r=texture(uRefl,uv+push+rip*mix(vec2(.030,.05),vec2(.004,.009),puddle)).rgb;
		float fr=.12+.88*pow(1.-max(V.y,0.),4.); col=mix(col,r,clamp(puddle*(.35+.6*fr)+(.10+.28*uWet)*fr,0.,.85));
	}
	// 霧只吃遊玩平面以後的距離，近處保持清楚
	float dist=max(0.,length(vP-uEye)-24.*(1.-uIndoor)); float f=1.-exp(-dist*uFogDen*(1.+1.6*exp(-max(vP.y,0.)*.22)));
	col=mix(col,uFogCol,f*(1.-uIndoor*step(-3.,vP.z)));
	o=vec4(col,1.);
}`;

export const DEPTH_VS = `${HEAD}
layout(location=0) in vec3 aPos; uniform mat4 uVP,uModel; void main(){ gl_Position=uVP*uModel*vec4(aPos,1.); }`;
export const DEPTH_FS = `${HEAD} void main(){}`;

export const FULL_VS = `${HEAD}
out vec2 vUv; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); vUv=p*.5+.5; gl_Position=vec4(p,.99999,1.); }`;

export const SKY_FS = `${HEAD}${NOISE}${LOOK}
in vec2 vUv; uniform mat4 uInvVP; uniform vec3 uMoonDir; uniform float uMoonSize,uCloud; uniform vec3 uMoonCol; out vec4 o;
void main(){
	vec4 f=uInvVP*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(f.xyz/f.w-uEye);
	float up=smoothstep(-.06,.27,d.y); vec3 c=mix(uSkyLow,uSkyTop,up);
	vec2 sp=vec2(atan(d.x,-d.z),d.y)*430.; float s=h21(floor(sp)); 
	c+=uStars*step(.9965,s)*(.35+1.5*fract(s*917.))*vec3(.75,.9,1.)*smoothstep(.0,.12,d.y)*(.7+.3*sin(uTime*1.3+s*4000.));
	float md=acos(clamp(dot(d,uMoonDir),-1.,1.)); float disc=smoothstep(uMoonSize,uMoonSize*.94,md);
	vec2 mp=(vec2(atan(d.x,-d.z),d.y)-vec2(atan(uMoonDir.x,-uMoonDir.z),uMoonDir.y))/uMoonSize;
	float crater=.72+.42*fbm(mp*2.3+5.)-.22*smoothstep(.42,.6,vnoise(mp*2.8+2.));
	float limb=sqrt(max(0.,1.-dot(mp,mp)*.75));
	c+=uMoonCol*(exp(-md*9.)*.10+exp(-md*34.)*.22);
	c=mix(c,uMoonCol*crater*(.45+.7*limb),disc);
	vec2 cp=vec2(atan(d.x,-d.z)*5.+uTime*.0035+uSeed,d.y*17.); float cl=smoothstep(.46,.78,fbm(cp)+.12*fbm(cp*4.));
	vec3 lit=mix(uSkyLow*1.25,uMoonCol*.34+uSkyTop,exp(-md*5.)); c=mix(c,lit,cl*uCloud*smoothstep(-.04,.08,d.y));
	o=vec4(c,1.);
}`;

export const SPRITE_VS = `${HEAD}
layout(location=0) in vec4 aPosSize; layout(location=1) in vec4 aCol; layout(location=2) in vec2 aKind;
uniform mat4 uVP; out vec2 vQ; out vec4 vC; flat out vec2 vK;
void main(){ vec2 q=vec2((gl_VertexID==1||gl_VertexID==2||gl_VertexID==4)?1.:-1.,(gl_VertexID==2||gl_VertexID==4||gl_VertexID==5)?1.:-1.);
	vQ=q; vC=aCol; vK=aKind; gl_Position=uVP*vec4(aPosSize.xyz+vec3(q*aPosSize.w,0),1.); }`;
export const SPRITE_FS = `${HEAD}${NOISE}${LIGHTS}
in vec2 vQ; in vec4 vC; flat in vec2 vK; uniform vec3 uAmbUp; out vec4 o;
void main(){ float r=length(vQ); if(r>1.) discard;
	if(vK.x<.5){ float n=fbm(vQ*1.6+vK.y); float a=smoothstep(1.,.25,r+.55*(n-.45))*vC.a; o=vec4(vC.rgb*(.7+.5*vQ.y*.4+.3*n),a); }
	else o=vec4(vC.rgb,vC.a*(1.-r*r)); }`;

// 超取樣縮回低解析度；深度取最近的，細桿件的霧才不會破
export const RESOLVE_FS = `${HEAD}
in vec2 vUv; uniform sampler2D uTex,uDepth; uniform int uSS; layout(location=0) out vec4 o; layout(location=1) out float d;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy)*uSS; vec3 c=vec3(0); float z=1.;
	for(int j=0;j<uSS;j++)for(int i=0;i<uSS;i++){ vec3 s=texelFetch(uTex,p+ivec2(i,j),0).rgb; c+=s/(1.+max(s.r,max(s.g,s.b))); z=min(z,texelFetch(uDepth,p+ivec2(i,j),0).r); }
	c/=float(uSS*uSS); o=vec4(c/max(1.-max(c.r,max(c.g,c.b)),.02),1.);
	// 存 1-z，半精度在遠處才夠細
	d=1.-z; }`;

// 空氣：燈光在霧裡的散射有解析解，日月光沿視線取樣陰影做出光束
export const AIR_FS = `${HEAD}${NOISE}${LOOK}${SHADOW}${LIGHTS}
in vec2 vUv; uniform sampler2D uTex,uDepth; uniform mat4 uInvVP; uniform vec2 uRes; uniform float uAir,uShaft,uAO,uNear,uFar; uniform vec4 uMist; uniform vec3 uMistCol; out vec4 o;
float lin(float z){ return 2.*uNear*uFar/(uFar+uNear-(z*2.-1.)*(uFar-uNear)); }
void main(){
	vec3 c=texture(uTex,vUv).rgb; float z=1.-texture(uDepth,vUv).r; float ld=lin(z);
	vec4 w=uInvVP*vec4(vUv*2.-1.,z*2.-1.,1.); vec3 P=w.xyz/w.w; vec3 D=P-uEye; float T=length(D); D/=T; T=min(T,160.);
	float j=h21(gl_FragCoord.xy);
	if(z<1.){ float occ=0.; float R=uAO*uRes.y/ld; 
		for(int i=0;i<12;i++){ float a=(float(i)+j)*2.399; float r=sqrt((float(i)+.5)/12.)*clamp(R,2.,22.);
			float s=ld-lin(1.-texture(uDepth,vUv+vec2(cos(a),sin(a))*r/uRes).r); occ+=smoothstep(.02,.2,s)*smoothstep(1.6,.5,s); }
		c*=1.-.62*(occ/12.); }
	vec3 add=vec3(0);
	for(int i=0;i<uLN;i++){ vec3 m=uEye-uLP[i].xyz; float b=dot(D,m); float h2=max(dot(m,m)-b*b,.05); float h=sqrt(h2);
		float I=(atan((T+b)/h)-atan(b/h))/h; float R=uLP[i].w; I=max(0.,I-3.14159/R); add+=uLC[i]*I; }
	c+=add*uAir;
	if(uShaft>0.){ float s=0.; float t0=uIndoor>.5?max(0.,T-9.):8.; float t1=min(T,uIndoor>.5?60.:58.); int n=uIndoor>.5?48:18; float dt=max(0.,t1-t0)/float(n);
		for(int i=0;i<n;i++){ vec3 p=uEye+D*(t0+dt*(float(i)+j)); if(uIndoor>.5&&(p.z<-2.3||p.z>1.5)) continue; s+=shadowAt(p)*(.6+.8*vnoise(p.xy*.5+uTime*.05)); }
		c+=uSunCol*s*dt*uShaft; }
	// 雨：前後幾層直立的平面，落在建築前面的才看得到，靠近燈的會被照亮
	if(uRain>0.&&uIndoor<.5){ const float Z[7]=float[7](9.,5.5,3.,.9,-1.2,-16.,-34.);
		for(int i=0;i<7;i++){ float t=(Z[i]-uEye.z)/D.z; if(t<=0.||t>T) continue; vec3 p=uEye+D*t; if(p.y<0.) continue;
			float w=.04*max(1.,t/22.); float cx=floor((p.x+p.y*uWind*.38)/w); float h=ih(ivec2(int(cx),i));
			float yy=p.y/3.4+uTime*(3.6+h)+h*31.; float f=fract(yy); float n=ih(ivec2(int(cx),int(floor(yy))*8+i+991));
			float len=.07+.08*uRain; if(n>.016+.05*uRain||f>len) continue;
			vec3 L=uAmbUp*1.5+uSkyLow*.35+uFogCol*.3;
			for(int k=0;k<uLN;k++){ vec3 d=uLP[k].xyz-p; float r2=dot(d,d); float R=uLP[k].w; float q=clamp(1.-r2/(R*R),0.,1.); L+=uLC[k]*q*q/(r2+1.2)*.55; }
			c=mix(c,L,(.2+.16*uRain)*(1.-.75*f/len)*(i>4?.6:1.)); } }
	// 封鎖區的濃霧：只在一段 x 範圍內累積
	if(uMist.w>0.){ float m=0.; float dt=min(T,70.)/12.; for(int i=0;i<12;i++){ vec3 p=uEye+D*dt*(float(i)+j);
			float g=smoothstep(uMist.x+uMist.y,uMist.x-uMist.y,p.x)*smoothstep(1.,-6.,p.z)*exp(-max(p.y,0.)*.13); m+=g*(.35+1.1*fbm(p.xy*.22+vec2(uTime*.03,p.z*.3))); }
		c=mix(c,uMistCol,1.-exp(-m*dt*uMist.w)); }
	o=vec4(c,1.);
}`;

export const BRIGHT_FS = `${HEAD}
in vec2 vUv; uniform sampler2D uTex; out vec4 o; void main(){ vec3 c=texture(uTex,vUv).rgb; float l=max(c.r,max(c.g,c.b)); o=vec4(min(c,vec3(8))*smoothstep(.75,1.8,l),1.); }`;
export const BLUR_FS = `${HEAD}
in vec2 vUv; uniform sampler2D uTex; uniform vec2 uDir; out vec4 o;
void main(){ vec3 c=texture(uTex,vUv).rgb*.227; vec2 d=uDir; float w[4]=float[4](.194,.121,.054,.016);
	for(int i=0;i<4;i++){ c+=(texture(uTex,vUv+d*float(i+1)).rgb+texture(uTex,vUv-d*float(i+1)).rgb)*w[i]; } o=vec4(c,1.); }`;

export const FINAL_FS = `${HEAD}
in vec2 vUv; uniform sampler2D uTex,uBloom,uBloom2; uniform float uExposure,uFade,uVig; uniform vec3 uShade,uGlow; out vec4 o;
const float B[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
void main(){
	vec3 c=texture(uTex,vUv).rgb+texture(uBloom,vUv).rgb*.42+texture(uBloom2,vUv).rgb*.34; c*=uExposure;
	c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2));
	float l=dot(c,vec3(.3,.59,.11)); c=mix(c+uShade*(1.-l)*(1.-l),c*uGlow,smoothstep(.1,.9,l)); c=mix(vec3(l),c,1.12);
	vec2 e=vUv-.5; c*=1.-uVig*dot(e,e)*1.5; c*=uFade;
	ivec2 p=ivec2(gl_FragCoord.xy)&3; float t=(B[p.y*4+p.x]+.5)/16.; const float N=44.;
	o=vec4(floor(clamp(c,0.,1.)*N+t)/N,1.);
}`;

// ── 角色：烘焙好的顏色與表面方向，站在場景裡跟其他東西一起受光 ──
export const HERO_VS = `${HEAD}
uniform mat4 uVP; uniform vec3 uFoot,uAxis; uniform vec4 uBox,uCell; uniform float uMirror; out vec3 vP; out vec2 vUv;
void main(){ vec2 q=vec2((gl_VertexID==1||gl_VertexID==2||gl_VertexID==4)?1.:0.,(gl_VertexID==2||gl_VertexID==4||gl_VertexID==5)?1.:0.);
	vec3 w=uFoot+uAxis*mix(uBox.x,uBox.y,q.x)+vec3(0,mix(uBox.z,uBox.w,q.y),0); vP=w; vUv=uCell.xy+vec2(q.x,1.-q.y)*uCell.zw;
	if(uMirror>.5) w.y=-w.y; gl_Position=uVP*vec4(w,1.); }`;

export const HERO_DEPTH_FS = `${HEAD}
in vec3 vP; in vec2 vUv; uniform sampler2D uColor; void main(){ if(texture(uColor,vUv).a<.4) discard; }`;

export const HERO_FS = `${HEAD}${LOOK}${SHADOW}${LIGHTS}
in vec3 vP; in vec2 vUv; uniform sampler2D uColor,uNormal; uniform float uMirror; out vec4 o;
void main(){
	vec4 t=texture(uColor,vUv,-.8); if(t.a<.4||(uMirror>.5&&vP.y<.0)) discard;
	vec3 c=pow(t.rgb,vec3(2.2)); vec3 n=texture(uNormal,vUv).rgb*2.-1.; float len=length(n);
	if(len<.35){ o=vec4(c*2.6,1.); return; }
	vec3 N=vec3(n.x,n.z,-n.y)/len; vec3 V=normalize(uEye-vP);
	// 往光源方向挪一段再查影子，避免被自己的影子蓋住
	float sh=shadowAt(vP+uSunDir*.95);
	float wrap=max((dot(N,uSunDir)+.35)/1.35,0.); vec3 amb=mix(uAmbDown,uAmbUp,N.y*.5+.5);
	// 環境光去掉一半色偏，臉和白髮在夜裡才認得出來
	vec3 L=mix(amb,vec3(dot(amb,vec3(.3,.5,.2))),.5)*1.7+vec3(.045)+uSunCol*wrap*sh;
	float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);
	for(int i=0;i<uLN;i++){ vec3 d=uLP[i].xyz-vP; float r2=dot(d,d); float R=uLP[i].w; float a=clamp(1.-r2*r2/(R*R*R*R),0.,1.);
		if(a<=0.) continue; d*=inversesqrt(r2); a=a*a/(r2+.6); float k=dot(N,d);
		// 背光也勾出輪廓，深色外套才不會糊進夜裡
		vec3 lc=mix(uLC[i],vec3(dot(uLC[i],vec3(.3,.5,.2))),.3);
		L+=min(lc*a*(max((k+.75)/1.75,0.)+rim*.9*max(-d.z+.4,0.)),vec3(1.1)); }
	L/=1.+.42*max(L.r,max(L.g,L.b)); vec3 col=c*L+rim*(uAmbUp*.22+uSunCol*sh*max(dot(N,uSunDir),0.)*.18);
	float dist=max(0.,length(vP-uEye)-24.*(1.-uIndoor)); col=mix(col,uFogCol,(1.-exp(-dist*uFogDen))*(1.-uIndoor));
	o=vec4(col,1.);
}`;
