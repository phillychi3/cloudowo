/** Ink 劇本在建置時編譯成 JSON 字串，見 vite.config.ts */
declare module '*.ink' {
	const story: string;
	export default story;
}
