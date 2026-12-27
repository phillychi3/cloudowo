import { paraglide } from '@inlang/paraglide-sveltekit/vite';
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { Compiler, CompilerOptions } from 'inkjs/full';
import { defineConfig, type Plugin } from 'vite';

function ink(): Plugin {
	return {
		name: 'ink',
		transform(source, id) {
			if (!id.endsWith('.ink')) return;
			const problems: string[] = [];
			const options = new CompilerOptions(null, [], false, (message) =>
				problems.push(message)
			);
			let json: string | void = undefined;
			try {
				json = new Compiler(source, options).Compile().ToJson();
			} catch (err) {
				problems.push(String(err));
			}
			if (problems.length || !json) this.error(problems.join('\n') || 'Ink 編譯失敗');
			return { code: `export default ${JSON.stringify(json)}`, map: null };
		}
	};
}

export default defineConfig({
	plugins: [
		ink(),
		tailwindcss(),
		sveltekit(),
		paraglide({
			project: './project.inlang',
			outdir: './src/lib/paraglide'
		})
	]
});
