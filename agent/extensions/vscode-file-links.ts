import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

// Rewrite rendered link destinations only. The session and the terminal's
// mouse handling stay unchanged. Fenced and inline code are passed through.
const markdownParts = /^ {0,3}(`{3,}|~{3,})[^\r\n]*(?:\r?\n|$)[\s\S]*?(?:^ {0,3}\1[ \t]*(?=\r?$)|(?![\s\S]))|(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\2(?!`)|\]\((<?)(file:\/\/\/[a-z]:\/[^\s<>()]+)(>?)(?=\))/gim;

export function renderVSCodeFileLinks(markdown: string): string {
	if (!markdown.toLowerCase().includes("file:///")) return markdown;
	return markdown.replace(markdownParts, (match, _fence, _code, left, uri, right) => {
		if (!uri || Boolean(left) !== Boolean(right)) return match;
		try {
			const url = new URL(uri);
			const file = fileURLToPath(url, { windows: true });
			if (url.hostname || url.hash || url.search || /[\x00-\x1f]/.test(file) || !/^[a-z]:\\[^:]+$/i.test(file) || file.endsWith("\\")) return match;
			return `](${left}vscode://file${url.pathname}${right}`;
		} catch {
			return match;
		}
	});
}

export default function (pi: ExtensionAPI) {
	if (process.platform === "win32" && process.env.TERM_PROGRAM === "vscode") {
		pi.registerMarkdownTransformer(renderVSCodeFileLinks, { messageTypes: ["assistant"] });
	}
}
