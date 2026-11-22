import { initializeMermaid } from "../lib/mermaid";

const DEFAULT_SOURCE = ``;

const STORAGE_KEY = "mermaid-playground:source";
const DEBOUNCE_MS = 350;

const textarea = document.querySelector<HTMLTextAreaElement>("#mp-source");
const preview = document.querySelector<HTMLElement>("#mermaid-preview");
const statusEl = document.querySelector<HTMLElement>("#mp-status");
const shareBtn = document.querySelector<HTMLButtonElement>("#mp-share");
const svgBtn = document.querySelector<HTMLButtonElement>("#mp-export-svg");
const pngBtn = document.querySelector<HTMLButtonElement>("#mp-export-png");
const resetBtn = document.querySelector<HTMLButtonElement>("#mp-reset");
const toast = document.querySelector<HTMLElement>("#mp-toast");

if (textarea && preview) {
	const editor = textarea;
	const previewEl = preview;

	type StatusState = "idle" | "rendering" | "ok" | "error";

	let mermaidPromise: Promise<typeof import("mermaid").default> | null = null;
	let renderVersion = 0;
	let latestSvg: SVGSVGElement | null = null;
	let debounceTimer: number | undefined;
	let toastTimer: number | undefined;

	function loadMermaid(): Promise<typeof import("mermaid").default> {
		mermaidPromise ??= import("mermaid").then((module) => module.default);
		return mermaidPromise;
	}

	function encodeShare(value: string): string {
		const bytes = new TextEncoder().encode(value);
		let binary = "";
		const chunkSize = 0x8000;
		for (let i = 0; i < bytes.length; i += chunkSize) {
			binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
		}
		return btoa(binary)
			.replace(/\+/g, "-")
			.replace(/\//g, "_")
			.replace(/=+$/, "");
	}

	function decodeShare(value: string): string {
		const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
		const padded =
			normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
		const binary = atob(padded);
		const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
		return new TextDecoder().decode(bytes);
	}

	function readInitialSource(): string {
		const shared = new URLSearchParams(window.location.search).get("c");
		if (shared) {
			try {
				const decoded = decodeShare(shared);
				if (decoded.trim()) return decoded;
			} catch {
				// Fall through to a local draft / the default example.
			}
		}

		try {
			const stored = window.localStorage.getItem(STORAGE_KEY);
			if (stored?.trim()) return stored;
		} catch {
			// localStorage may be unavailable (private mode, blocked storage).
		}

		return DEFAULT_SOURCE;
	}

	function saveSource(value: string): void {
		try {
			window.localStorage.setItem(STORAGE_KEY, value);
		} catch {
			// Ignore storage failures — sharing still works via the URL.
		}
	}

	function updateShareParam(value: string): void {
		const url = new URL(window.location.href);
		if (value.trim()) {
			url.searchParams.set("c", encodeShare(value));
		} else {
			url.searchParams.delete("c");
		}
		window.history.replaceState(null, "", url);
	}

	function setStatus(state: StatusState, label: string): void {
		if (!statusEl) return;
		statusEl.dataset.state = state;
		statusEl.textContent = label;
	}

	function setExportEnabled(enabled: boolean): void {
		if (svgBtn) svgBtn.disabled = !enabled;
		if (pngBtn) pngBtn.disabled = !enabled;
	}

	function showToast(message: string): void {
		if (!toast) return;
		toast.textContent = message;
		toast.classList.add("is-visible");
		window.clearTimeout(toastTimer);
		toastTimer = window.setTimeout(() => {
			toast.classList.remove("is-visible");
		}, 2200);
	}

	function emptyState(): HTMLElement {
		const el = document.createElement("div");
		el.className = "mp-placeholder";
		el.textContent = "Preview Here.";
		return el;
	}

	function errorState(error: unknown): HTMLElement {
		const wrapper = document.createElement("div");
		wrapper.className = "mp-error";

		const title = document.createElement("p");
		title.className = "mp-error-title";
		title.textContent = "FAILED";

		const message = document.createElement("pre");
		message.textContent =
			error instanceof Error ? error.message : String(error);

		wrapper.append(title, message);
		return wrapper;
	}

	async function render(): Promise<void> {
		const version = ++renderVersion;
		const source = editor.value;

		if (!source.trim()) {
			latestSvg = null;
			previewEl.replaceChildren(emptyState());
			previewEl.removeAttribute("aria-busy");
			setExportEnabled(false);
			setStatus("idle", "Waiting...");
			return;
		}

		previewEl.setAttribute("aria-busy", "true");
		setStatus("rendering", "Just a moment...");

		try {
			const mermaid = await loadMermaid();
			initializeMermaid(mermaid, {
				securityLevel: "strict",
				htmlLabels: false,
				suppressErrorRendering: true,
				flowchart: {
					htmlLabels: false,
					useMaxWidth: true,
					curve: "linear",
				},
			});

			const { svg } = await mermaid.render(
				`mermaid-playground-${version}-${Date.now()}`,
				source,
			);

			if (version !== renderVersion) return;

			previewEl.innerHTML = svg;
			const svgEl = previewEl.querySelector("svg");
			if (svgEl) {
				svgEl.style.maxWidth = "100%";
				svgEl.style.height = "auto";
			}

			latestSvg = svgEl;
			setExportEnabled(Boolean(svgEl));
			setStatus("ok", "Done");
		} catch (error) {
			if (version !== renderVersion) return;
			latestSvg = null;
			setExportEnabled(false);
			previewEl.replaceChildren(errorState(error));
			setStatus("error", "FAILED");
		} finally {
			if (version === renderVersion) {
				previewEl.removeAttribute("aria-busy");
			}
		}
	}

	function scheduleRender(): void {
		window.clearTimeout(debounceTimer);
		const source = editor.value;
		saveSource(source);
		debounceTimer = window.setTimeout(() => {
			updateShareParam(source);
			void render();
		}, DEBOUNCE_MS);
	}

	function svgPayload(svg: SVGSVGElement): {
		markup: string;
		width: number;
		height: number;
	} {
		const clone = svg.cloneNode(true) as SVGSVGElement;
		clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
		clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");

		const viewBox = (clone.getAttribute("viewBox") ?? "")
			.trim()
			.split(/[\s,]+/)
			.map(Number);

		let width =
			viewBox.length === 4 && viewBox[2] > 0 ? viewBox[2] : 0;
		let height =
			viewBox.length === 4 && viewBox[3] > 0 ? viewBox[3] : 0;

		if (!width || !height) {
			const rect = svg.getBoundingClientRect();
			width = width || rect.width || 800;
			height = height || rect.height || 600;
		}

		clone.setAttribute("width", String(width));
		clone.setAttribute("height", String(height));
		clone.style.maxWidth = "";

		return {
			markup: new XMLSerializer().serializeToString(clone),
			width,
			height,
		};
	}

	function download(blob: Blob, filename: string): void {
		const url = URL.createObjectURL(blob);
		const link = document.createElement("a");
		link.href = url;
		link.download = filename;
		document.body.appendChild(link);
		link.click();
		link.remove();
		window.setTimeout(() => URL.revokeObjectURL(url), 1000);
	}

	function exportSvg(): void {
		if (!latestSvg) return;
		const { markup } = svgPayload(latestSvg);
		const content = `<?xml version="1.0" encoding="UTF-8"?>\n${markup}`;
		download(
			new Blob([content], { type: "image/svg+xml;charset=utf-8" }),
			"mermaid-diagram.svg",
		);
		showToast("Done");
	}

	async function exportPng(): Promise<void> {
		if (!latestSvg) return;

		const { markup, width, height } = svgPayload(latestSvg);
		const scale = Math.min(2, 8192 / width, 8192 / height);
		const blob = new Blob([markup], {
			type: "image/svg+xml;charset=utf-8",
		});
		const url = URL.createObjectURL(blob);

		try {
			const image = new Image();
			image.decoding = "async";

			await new Promise<void>((resolve, reject) => {
				image.onload = () => resolve();
				image.onerror = () =>
					reject(new Error("Can't load the SVG image for export"));
				image.src = url;
			});

			const canvas = document.createElement("canvas");
			canvas.width = Math.max(1, Math.round(width * scale));
			canvas.height = Math.max(1, Math.round(height * scale));

			const context = canvas.getContext("2d");
			if (!context) throw new Error("Unable to create export canvas");

			context.scale(scale, scale);
			context.fillStyle =
				document.documentElement.getAttribute("data-mode") === "dark"
					? "#0f0f0f"
					: "#ffffff";
			context.fillRect(0, 0, width, height);
			context.drawImage(image, 0, 0, width, height);

			const png = await new Promise<Blob | null>((resolve) =>
				canvas.toBlob(resolve, "image/png"),
			);
			if (!png) throw new Error("PNG Encoding failed");

			download(png, "mermaid-diagram.png");
			showToast("Failed");
		} catch (error) {
			showToast(
				error instanceof Error ? error.message : "Failed",
			);
		} finally {
			URL.revokeObjectURL(url);
		}
	}

	async function copyShareLink(): Promise<void> {
		updateShareParam(editor.value);
		const link = window.location.href;

		try {
			await navigator.clipboard.writeText(link);
			showToast("Copied");
			return;
		} catch {
			// Fall back to the legacy copy command.
		}

		const helper = document.createElement("textarea");
		helper.value = link;
		helper.setAttribute("readonly", "");
		helper.style.position = "fixed";
		helper.style.opacity = "0";
		document.body.appendChild(helper);
		helper.select();

		let copied = false;
		try {
			copied = document.execCommand("copy");
		} catch {
			copied = false;
		}
		helper.remove();

		showToast(copied ? "Copied" : "Failed");
	}

	editor.value = readInitialSource();
	updateShareParam(editor.value);
	setExportEnabled(false);
	void render();

	editor.addEventListener("input", scheduleRender);

	shareBtn?.addEventListener("click", () => {
		void copyShareLink();
	});
	svgBtn?.addEventListener("click", exportSvg);
	pngBtn?.addEventListener("click", () => {
		void exportPng();
	});
	resetBtn?.addEventListener("click", () => {
		editor.value = DEFAULT_SOURCE;
		saveSource(DEFAULT_SOURCE);
		updateShareParam(DEFAULT_SOURCE);
		void render();
		editor.focus();
	});

	new MutationObserver(() => {
		void render();
	}).observe(document.documentElement, {
		attributes: true,
		attributeFilter: ["data-mode"],
	});
}
