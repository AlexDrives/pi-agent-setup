import { lstat, open, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, normalize } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

type ClipboardImage = { type: "image"; data: string; mimeType: "image/png" | "image/jpeg" | "image/webp" | "image/gif" };
const maxBytes = 12 * 1024 * 1024;
const maxImages = 8;
const maxTotalBytes = 24 * 1024 * 1024;
const png = Buffer.from("89504e470d0a1a0a", "hex");

function pathPattern(path: string): string {
	return path.split(/[\\/]/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\\\/]");
}

function mimeType(bytes: Buffer): ClipboardImage["mimeType"] | undefined {
	if (bytes.subarray(0, 8).equals(png)) return "image/png";
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
	if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
	if (/^GIF8[79]a$/.test(bytes.toString("ascii", 0, 6))) return "image/gif";
}

export default function (pi: ExtensionAPI) {
	pi.on("input", async (event, ctx) => {
		if (event.source !== "interactive" || !event.text.includes("pi-clipboard-")) return;
		if (pi.getSettings().images?.blockImages) return;
		const temp = normalize(tmpdir());
		const root = await realpath(temp).catch(() => undefined);
		if (!root) return;
		const roots = [...new Set([temp, root])].filter(isAbsolute).map(pathPattern).join("|");
		const paths = new RegExp(`(?<![\\w./\\\\:-])(?:${roots})[\\\\/]pi-clipboard-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\\.(?:png|jpe?g|webp|gif)(?![\\w/\\\\.])`, process.platform === "win32" ? "gi" : "g");
		const matches = [...event.text.matchAll(paths)];
		if (!matches.length) return;
		if (ctx.model && !ctx.model.input.includes("image")) {
			ctx.ui.notify("当前模型未声明图片输入；保留截图路径。", "warning");
			return;
		}

		const images: (ClipboardImage | NonNullable<typeof event.images>[number])[] = [...(event.images ?? [])];
		const attached = new Map<string, number>();
		let text = "";
		let cursor = 0;
		let failed = 0;
		let totalBytes = 0;
		for (const match of matches) {
			const path = match[0];
			let number: number | undefined;
			try {
				const canonical = await realpath(path);
				if (dirname(canonical) === root && (await lstat(path)).isFile()) {
					number = attached.get(canonical);
					if (number === undefined && images.length < maxImages) {
						const file = await open(canonical, "r");
						try {
							const info = await file.stat();
							if (info.isFile() && info.size > 0 && info.size <= maxBytes && totalBytes + info.size <= maxTotalBytes) {
								const bytes = Buffer.alloc(info.size);
								const { bytesRead } = await file.read({ buffer: bytes, length: bytes.length, position: 0 });
								const type = bytesRead === bytes.length ? mimeType(bytes) : undefined;
								if (type) {
									images.push({ type: "image", data: bytes.toString("base64"), mimeType: type });
									totalBytes += bytes.length;
									number = images.length;
									attached.set(canonical, number);
								}
							}
						} finally {
							await file.close();
						}
					}
				}
			} catch { /* Keep unreadable paths as text. */ }
			const start = match.index!;
			text += event.text.slice(cursor, start) + (number === undefined ? path : `[图片 ${number}]`);
			cursor = start + path.length;
			if (number === undefined) failed++;
		}
		if (failed) ctx.ui.notify(`${failed} 个截图路径未能转成附件，已保留原路径。`, "warning");
		if (!attached.size) return;
		ctx.ui.notify(`已附加 ${attached.size} 张图片。`, "info");
		return { action: "transform", text: text + event.text.slice(cursor), images };
	});
}
