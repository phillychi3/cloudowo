import { STRIDE, type Geo } from './geo';
import { identity, invert, lookAt, mul, norm, ortho, perspective, type M4, type V3 } from './math';
import * as S from './shaders';

export type Mesh = {
	vao: WebGLVertexArrayObject;
	buf: WebGLBuffer;
	count: number;
	x0: number;
	x1: number;
};
export type PointLight = { p: V3; c: V3; r: number };
/** kind 0 = 煙，1 = 發亮的小點 */
export type Sprite = { p: V3; size: number; c: V3; a: number; kind: 0 | 1; seed: number };
/** 角色的一格：腳底位置、這格在貼圖的範圍、四邊相對腳底的距離（公尺） */
export type Hero = {
	foot: V3;
	cell: [number, number, number, number];
	box: [number, number, number, number];
};
export type Camera = { eye: V3; target: V3; fov: number; near: number; far: number };

/** 一個時刻的光線；顏色都是線性空間 */
export type Look = {
	skyTop: V3;
	skyLow: V3;
	sun: V3;
	sunDir: V3;
	ambUp: V3;
	ambDown: V3;
	fog: V3;
	fogDen: number;
	stars: number;
	cloud: number;
	moon: V3;
	moonDir: V3;
	moonSize: number;
	/** 燈光在空氣中的散射 */
	air: number;
	shaft: number;
	exposure: number;
	shade: V3;
	glow: V3;
	/** 人造光的強度，白天比較弱 */
	lamps: number;
	/** 地面濕的程度、雨勢（0 到 1）；風的正值往右吹 */
	wet: number;
	rain: number;
	wind: number;
};

export type Frame = {
	look: Look;
	camera: Camera;
	time: number;
	seed: number;
	wear: number;
	indoor: boolean;
	meshes: Mesh[];
	/** 會反光的地面，不畫進倒影 */
	ground: Mesh[];
	actors: { mesh: Mesh; m: M4 }[];
	hero?: Hero;
	lights: PointLight[];
	sprites: Sprite[];
	flicker: number[];
	fade: number;
	/** 陰影貼圖涵蓋的中心與半徑 */
	focus: V3;
	focusR: number;
	mist?: { x: number; soft: number; den: number; c: V3 };
};

type Prog = { p: WebGLProgram; u: (name: string) => WebGLUniformLocation | null };
type Target = {
	fbo: WebGLFramebuffer;
	tex: WebGLTexture[];
	depth?: WebGLTexture;
	w: number;
	h: number;
};

const SHADOW = 2048;

export class Engine {
	private gl: WebGL2RenderingContext;
	private progs: Record<
		| 'hero'
		| 'heroDepth'
		| 'scene'
		| 'depth'
		| 'sky'
		| 'sprite'
		| 'resolve'
		| 'air'
		| 'bright'
		| 'blur'
		| 'final',
		Prog
	>;
	private shadow: Target;
	private t!: Record<'scene' | 'refl' | 'low' | 'air' | 'b1' | 'b1t' | 'b2' | 'b2t', Target>;
	private color: WebGLTexture;
	private normal: WebGLTexture;
	private atlas: WebGLTexture;
	private screen: WebGLTexture;
	private empty: WebGLVertexArrayObject;
	private spriteBuf: WebGLBuffer;
	private spriteVao: WebGLVertexArrayObject;
	/** 超取樣倍率；跟不上時降成 1 */
	ss = 2;
	private depthFormat: number;
	private before = 0;
	private slow = 0;
	private W = 0;
	private H = 0;

	constructor(private canvas: HTMLCanvasElement) {
		const gl = canvas.getContext('webgl2', {
			antialias: false,
			alpha: false,
			powerPreference: 'high-performance'
		});
		if (!gl) throw new Error('WebGL2 is not available');
		// 有些手機只給半精度
		if (gl.getExtension('EXT_color_buffer_float')) this.depthFormat = gl.R32F;
		else if (gl.getExtension('EXT_color_buffer_half_float')) this.depthFormat = gl.R16F;
		else throw new Error('Float render targets are not available');
		this.gl = gl;
		const prog = (vs: string, fs: string): Prog => {
			const p = gl.createProgram()!;
			for (const [type, src] of [
				[gl.VERTEX_SHADER, vs],
				[gl.FRAGMENT_SHADER, fs]
			] as const) {
				const s = gl.createShader(type)!;
				gl.shaderSource(s, src);
				gl.compileShader(s);
				if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
					throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
				gl.attachShader(p, s);
				gl.deleteShader(s);
			}
			gl.linkProgram(p);
			if (!gl.getProgramParameter(p, gl.LINK_STATUS))
				throw new Error(gl.getProgramInfoLog(p) ?? 'link');
			const cache = new Map<string, WebGLUniformLocation | null>();
			return {
				p,
				u: (name) => {
					if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name));
					return cache.get(name)!;
				}
			};
		};
		this.progs = {
			hero: prog(S.HERO_VS, S.HERO_FS),
			heroDepth: prog(S.HERO_VS, S.HERO_DEPTH_FS),
			scene: prog(S.SCENE_VS, S.SCENE_FS),
			depth: prog(S.DEPTH_VS, S.DEPTH_FS),
			sky: prog(S.FULL_VS, S.SKY_FS),
			sprite: prog(S.SPRITE_VS, S.SPRITE_FS),
			resolve: prog(S.FULL_VS, S.RESOLVE_FS),
			air: prog(S.FULL_VS, S.AIR_FS),
			bright: prog(S.FULL_VS, S.BRIGHT_FS),
			blur: prog(S.FULL_VS, S.BLUR_FS),
			final: prog(S.FULL_VS, S.FINAL_FS)
		};
		this.shadow = this.target(SHADOW, SHADOW, [], true);
		gl.bindTexture(gl.TEXTURE_2D, this.shadow.depth!);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

		const blank = () => {
			const t = gl.createTexture()!;
			gl.bindTexture(gl.TEXTURE_2D, t);
			gl.texImage2D(
				gl.TEXTURE_2D,
				0,
				gl.RGBA,
				1,
				1,
				0,
				gl.RGBA,
				gl.UNSIGNED_BYTE,
				new Uint8Array(4)
			);
			return t;
		};
		this.color = blank();
		this.normal = blank();
		this.atlas = blank();
		this.screen = blank();
		this.empty = gl.createVertexArray()!;
		this.spriteBuf = gl.createBuffer()!;
		this.spriteVao = gl.createVertexArray()!;
		gl.bindVertexArray(this.spriteVao);
		gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuf);
		[4, 4, 2].reduce((off, n, i) => {
			gl.enableVertexAttribArray(i);
			gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, off);
			gl.vertexAttribDivisor(i, 1);
			return off + n * 4;
		}, 0);
		gl.bindVertexArray(null);
	}

	private target(
		w: number,
		h: number,
		formats: number[],
		depth = false,
		filter?: number
	): Target {
		const { gl } = this;
		const fbo = gl.createFramebuffer()!;
		gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
		const make = (format: number, attach: number, f: number) => {
			const t = gl.createTexture()!;
			gl.bindTexture(gl.TEXTURE_2D, t);
			gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
			gl.framebufferTexture2D(gl.FRAMEBUFFER, attach, gl.TEXTURE_2D, t, 0);
			return t;
		};
		const tex = formats.map((f, i) =>
			make(
				f,
				gl.COLOR_ATTACHMENT0 + i,
				f === this.depthFormat ? gl.NEAREST : (filter ?? gl.LINEAR)
			)
		);
		gl.drawBuffers(tex.length ? tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]);
		const d = depth ? make(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT, gl.NEAREST) : undefined;
		if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
			throw new Error('Render target incomplete');
		return { fbo, tex, depth: d, w, h };
	}

	/** 連續一秒多都低於約 38 fps 就降畫質；切換分頁和換場景造成的停頓不算 */
	private pace() {
		const now = performance.now();
		const dt = now - this.before;
		this.before = now;
		if (this.ss === 1 || dt > 400) return;
		this.slow = dt > 26 ? this.slow + dt : Math.max(0, this.slow - dt * 2);
		if (this.slow < 1500) return;
		this.ss = 1;
		const { W, H } = this;
		this.W = 0;
		this.resize(W, H);
	}

	resize(W: number, H: number) {
		if (W === this.W && H === this.H) return;
		const { gl } = this;
		if (this.t)
			for (const t of Object.values(this.t)) {
				gl.deleteFramebuffer(t.fbo);
				t.tex.forEach((x) => gl.deleteTexture(x));
				if (t.depth) gl.deleteTexture(t.depth);
			}
		this.W = this.canvas.width = W;
		this.H = this.canvas.height = H;
		const { ss } = this;
		const f = gl.RGBA16F;
		const q = (n: number, k: number) => Math.max(1, Math.ceil(n / k));
		this.t = {
			scene: this.target(W * ss, H * ss, [f], true),
			refl: this.target(W, H, [f], true),
			low: this.target(W, H, [f, this.depthFormat]),
			air: this.target(W, H, [f]),
			b1: this.target(q(W, 2), q(H, 2), [f]),
			b1t: this.target(q(W, 2), q(H, 2), [f]),
			b2: this.target(q(W, 8), q(H, 8), [f]),
			b2t: this.target(q(W, 8), q(H, 8), [f])
		};
	}

	mesh(geo: Geo): Mesh {
		const { gl } = this;
		const data = geo.build();
		const vao = gl.createVertexArray()!;
		gl.bindVertexArray(vao);
		const buf = gl.createBuffer()!;
		gl.bindBuffer(gl.ARRAY_BUFFER, buf);
		gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
		for (let i = 0; i < 5; i++) gl.enableVertexAttribArray(i);
		gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0);
		gl.vertexAttribPointer(1, 3, gl.BYTE, true, STRIDE, 12);
		gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, STRIDE, 16);
		gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_BYTE, STRIDE, 20);
		gl.vertexAttribPointer(4, 2, gl.UNSIGNED_SHORT, true, STRIDE, 24);
		gl.bindVertexArray(null);
		const f = new Float32Array(data);
		let x0 = Infinity;
		let x1 = -Infinity;
		for (let i = 0; i < f.length; i += STRIDE / 4) {
			x0 = Math.min(x0, f[i]);
			x1 = Math.max(x1, f[i]);
		}
		return { vao, buf, count: geo.count, x0, x1 };
	}

	free(mesh: Mesh) {
		this.gl.deleteVertexArray(mesh.vao);
		this.gl.deleteBuffer(mesh.buf);
	}

	upload(which: 'atlas' | 'screen' | 'color' | 'normal', source: TexImageSource) {
		const { gl } = this;
		gl.bindTexture(gl.TEXTURE_2D, this[which]);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
		gl.generateMipmap(gl.TEXTURE_2D);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
		gl.texParameteri(
			gl.TEXTURE_2D,
			gl.TEXTURE_MAG_FILTER,
			which === 'screen' ? gl.NEAREST : gl.LINEAR
		);
	}

	/** 相機的 VP 矩陣，網頁文字也用它對位 */
	matrix(c: Camera): M4 {
		return mul(perspective(c.fov, this.W / this.H, c.near, c.far), lookAt(c.eye, c.target));
	}

	render(f: Frame) {
		if (f.fade === 1) this.pace();
		const { gl, progs, t } = this;
		const { look, camera } = f;
		const vp = this.matrix(camera);
		const inv = invert(vp);

		const bind = (unit: number, tex: WebGLTexture) => {
			gl.activeTexture(gl.TEXTURE0 + unit);
			gl.bindTexture(gl.TEXTURE_2D, tex);
		};
		const into = (target: Target | null) => {
			gl.bindFramebuffer(gl.FRAMEBUFFER, target?.fbo ?? null);
			gl.viewport(0, 0, target?.w ?? this.W, target?.h ?? this.H);
		};
		const use = (p: Prog) => (gl.useProgram(p.p), p.u);
		const full = () => {
			gl.bindVertexArray(this.empty);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
		};
		const draw = (u: Prog['u'], m: Mesh, model: M4) => {
			gl.uniformMatrix4fv(u('uModel'), false, model);
			gl.bindVertexArray(m.vao);
			gl.drawArrays(gl.TRIANGLES, 0, m.count);
		};
		const hero = (p: Prog, h: Hero, m: M4, axis: V3, mirror: boolean) => {
			const u = p.u;
			gl.uniformMatrix4fv(u('uVP'), false, m);
			gl.uniform3fv(u('uFoot'), h.foot);
			gl.uniform3fv(u('uAxis'), axis);
			gl.uniform4fv(u('uBox'), h.box);
			gl.uniform4fv(u('uCell'), h.cell);
			gl.uniform1f(u('uMirror'), +mirror);
			gl.uniform1i(u('uColor'), 2);
			gl.uniform1i(u('uNormal'), 3);
			bind(2, this.color);
			bind(3, this.normal);
			gl.bindVertexArray(this.empty);
			gl.drawArrays(gl.TRIANGLES, 0, 6);
		};
		const I = identity();
		// 視錐以外的區塊不畫；遠景看得比較寬，只剔除近景用的分塊
		const statics = f.meshes;

		// 離鏡頭最近的光源優先
		const lights = [...f.lights]
			.sort(
				(a, b) =>
					Math.abs(a.p[0] - camera.target[0]) -
					a.r -
					Math.abs(b.p[0] - camera.target[0]) +
					b.r
			)
			.slice(0, S.MAX_LIGHTS);
		const lp = new Float32Array(S.MAX_LIGHTS * 4);
		const lc = new Float32Array(S.MAX_LIGHTS * 3);
		lights.forEach((l, i) => {
			lp.set([...l.p, l.r], i * 4);
			lc.set(l.c, i * 3);
		});

		// ── 陰影；對齊到貼圖格子，鏡頭移動時邊緣才不會抖 ──
		const R = f.focusR;
		const texel = (R * 2) / SHADOW;
		const snapped = f.focus.map((v) => Math.round(v / texel / 16) * texel * 16) as V3;
		const dir = norm(look.sunDir);
		const svp = mul(
			ortho(-R, R, -R, R, 1, 160),
			lookAt(
				[snapped[0] + dir[0] * 80, snapped[1] + dir[1] * 80, snapped[2] + dir[2] * 80],
				snapped
			)
		);
		into(this.shadow);
		gl.enable(gl.DEPTH_TEST);
		gl.depthMask(true);
		gl.disable(gl.BLEND);
		gl.clearDepth(1);
		gl.clear(gl.DEPTH_BUFFER_BIT);
		gl.enable(gl.POLYGON_OFFSET_FILL);
		gl.polygonOffset(2, 4);
		{
			const u = use(progs.depth);
			gl.uniformMatrix4fv(u('uVP'), false, svp);
			for (const m of [...statics, ...f.ground]) draw(u, m, I);
			for (const a of f.actors) draw(u, a.mesh, a.m);
			if (f.hero) {
				// 投影時讓平面正對太陽，影子才有完整的人形
				use(progs.heroDepth);
				hero(progs.heroDepth, f.hero, svp, norm([dir[2], 0, -dir[0]]), false);
			}
		}
		gl.disable(gl.POLYGON_OFFSET_FILL);

		const common = (u: Prog['u']) => {
			gl.uniform3fv(u('uSkyTop'), look.skyTop);
			gl.uniform3fv(u('uSkyLow'), look.skyLow);
			gl.uniform3fv(u('uSunCol'), look.sun);
			gl.uniform3fv(u('uSunDir'), dir);
			gl.uniform3fv(u('uAmbUp'), look.ambUp);
			gl.uniform3fv(u('uAmbDown'), look.ambDown);
			gl.uniform3fv(u('uFogCol'), look.fog);
			gl.uniform1f(u('uFogDen'), look.fogDen);
			gl.uniform1f(u('uTime'), f.time);
			gl.uniform1f(u('uWet'), look.wet);
			gl.uniform1f(u('uRain'), look.rain);
			gl.uniform1f(u('uWind'), look.wind);
			gl.uniform1f(u('uStars'), look.stars);
			gl.uniform1f(u('uSeed'), f.seed);
			gl.uniform1f(u('uIndoor'), +f.indoor);
			gl.uniform3fv(u('uEye'), camera.eye);
			gl.uniformMatrix4fv(u('uShadowVP'), false, svp);
			gl.uniform4fv(u('uLP'), lp);
			gl.uniform3fv(u('uLC'), lc);
			gl.uniform1i(u('uLN'), lights.length);
			gl.uniformMatrix4fv(u('uInvVP'), false, inv);
			gl.uniform1i(u('uShadow'), 0);
			bind(0, this.shadow.depth!);
		};
		const sky = () => {
			const u = use(progs.sky);
			common(u);
			gl.uniform3fv(u('uMoonDir'), norm(look.moonDir));
			gl.uniform1f(u('uMoonSize'), look.moonSize);
			gl.uniform3fv(u('uMoonCol'), look.moon);
			gl.uniform1f(u('uCloud'), look.cloud);
			gl.depthMask(false);
			full();
			gl.depthMask(true);
		};
		const scene = (target: Target, mirror: boolean) => {
			into(target);
			gl.clearColor(0, 0, 0, 1);
			gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
			if (!mirror) sky();
			else {
				gl.clearColor(...look.fog, 1);
				gl.clear(gl.COLOR_BUFFER_BIT);
			}
			const u = use(progs.scene);
			common(u);
			gl.uniformMatrix4fv(u('uVP'), false, vp);
			gl.uniform1f(u('uMirror'), +mirror);
			gl.uniform1f(u('uWear'), f.wear);
			gl.uniform1fv(u('uFlick'), f.flicker);
			gl.uniform2f(u('uRes'), target.w, target.h);
			gl.uniform1i(u('uRefl'), 1);
			gl.uniform1i(u('uAtlas'), 2);
			gl.uniform1i(u('uScreen'), 3);
			bind(1, mirror ? this.atlas : t.refl.tex[0]);
			bind(2, this.atlas);
			bind(3, this.screen);
			for (const m of statics) draw(u, m, I);
			for (const a of f.actors) draw(u, a.mesh, a.m);
			if (!mirror) for (const m of f.ground) draw(u, m, I);
			if (f.hero) {
				common(use(progs.hero));
				hero(progs.hero, f.hero, vp, [1, 0, 0], mirror);
			}
		};
		if (f.ground.length) scene(t.refl, true);
		scene(t.scene, false);

		if (f.sprites.length) {
			const u = use(progs.sprite);
			const data = new Float32Array(f.sprites.length * 10);
			[...f.sprites]
				.sort((a, b) => a.p[2] - b.p[2])
				.forEach((s, i) => data.set([...s.p, s.size, ...s.c, s.a, s.kind, s.seed], i * 10));
			gl.uniformMatrix4fv(u('uVP'), false, vp);
			gl.bindVertexArray(this.spriteVao);
			gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuf);
			gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
			gl.enable(gl.BLEND);
			gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
			gl.depthMask(false);
			gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, f.sprites.length);
			gl.depthMask(true);
			gl.disable(gl.BLEND);
		}
		gl.disable(gl.DEPTH_TEST);

		// ── 後製 ──
		into(t.low);
		{
			const u = use(progs.resolve);
			gl.uniform1i(u('uTex'), 0);
			gl.uniform1i(u('uDepth'), 1);
			gl.uniform1i(u('uSS'), this.ss);
			bind(0, t.scene.tex[0]);
			bind(1, t.scene.depth!);
			full();
		}
		into(t.air);
		{
			const u = use(progs.air);
			common(u);
			gl.uniform1i(u('uTex'), 1);
			gl.uniform1i(u('uDepth'), 2);
			bind(1, t.low.tex[0]);
			bind(2, t.low.tex[1]);
			gl.uniform2f(u('uRes'), this.W, this.H);
			gl.uniform1f(u('uAir'), look.air);
			gl.uniform1f(u('uShaft'), look.shaft);
			gl.uniform1f(u('uAO'), f.indoor ? 0.32 : 0.9);
			gl.uniform1f(u('uNear'), camera.near);
			gl.uniform1f(u('uFar'), camera.far);
			gl.uniform4f(u('uMist'), f.mist?.x ?? 0, f.mist?.soft ?? 1, 0, f.mist?.den ?? 0);
			gl.uniform3fv(u('uMistCol'), f.mist?.c ?? [0, 0, 0]);
			full();
		}
		const pass = (p: Prog, src: Target, dst: Target, dx = 0, dy = 0) => {
			into(dst);
			const u = use(p);
			gl.uniform1i(u('uTex'), 0);
			gl.uniform2f(u('uDir'), dx / src.w, dy / src.h);
			bind(0, src.tex[0]);
			full();
		};
		pass(progs.bright, t.air, t.b1);
		pass(progs.blur, t.b1, t.b1t, 1, 0);
		pass(progs.blur, t.b1t, t.b1, 0, 1);
		pass(progs.blur, t.b1, t.b2, 2, 0);
		pass(progs.blur, t.b2, t.b2t, 1, 0);
		pass(progs.blur, t.b2t, t.b2, 0, 1);
		into(null);
		{
			const u = use(progs.final);
			gl.uniform1i(u('uTex'), 0);
			gl.uniform1i(u('uBloom'), 1);
			gl.uniform1i(u('uBloom2'), 2);
			bind(0, t.air.tex[0]);
			bind(1, t.b1.tex[0]);
			bind(2, t.b2.tex[0]);
			gl.uniform1f(u('uExposure'), look.exposure);
			gl.uniform1f(u('uFade'), f.fade);
			gl.uniform1f(u('uVig'), f.indoor ? 0.75 : 0.55);
			gl.uniform3fv(u('uShade'), look.shade);
			gl.uniform3fv(u('uGlow'), look.glow);
			full();
		}
	}

	/** 釋放整個 context；瀏覽器同時存在的 WebGL context 數量有限 */
	destroy() {
		this.gl.getExtension('WEBGL_lose_context')?.loseContext();
	}
}
