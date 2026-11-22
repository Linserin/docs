import type { MermaidConfig } from "mermaid";

export type MermaidApi = (typeof import("mermaid"))["default"];

function getFontFamily(): string {
	const computedStyle = getComputedStyle(document.documentElement);
	const font = computedStyle.getPropertyValue("--nb-font-sans").trim();
	return font || "system-ui, -apple-system, sans-serif";
}

function getPageBackground(): string {
	const style = getComputedStyle(document.documentElement);
	const bg = style.getPropertyValue("--nb-background").trim();
	if (isMermaidSupportedColor(bg)) return bg;
	return document.documentElement.getAttribute("data-mode") === "dark"
		? "#0f0f0f"
		: "#ffffff";
}

function getThemeColor(name: string, fallback: string): string {
	const value = getComputedStyle(document.documentElement)
		.getPropertyValue(name)
		.trim();
	return isMermaidSupportedColor(value) ? value : fallback;
}

function isMermaidSupportedColor(value: string): boolean {
	return (
		/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value) ||
		/^rgba?\(\s*\d+(?:\.\d+)?%?\s*,\s*\d+(?:\.\d+)?%?\s*,\s*\d+(?:\.\d+)?%?(?:\s*,\s*(?:0|1|0?\.\d+|\d+(?:\.\d+)?%))?\s*\)$/i.test(value) ||
		/^hsla?\(\s*-?\d+(?:\.\d+)?(?:deg|rad|turn)?\s*,\s*\d+(?:\.\d+)?%\s*,\s*\d+(?:\.\d+)?%(?:\s*,\s*(?:0|1|0?\.\d+|\d+(?:\.\d+)?%))?\s*\)$/i.test(value)
	);
}

/**
 * Theme variables shared by the docs Mermaid renderer and the playground.
 * Values come from the Nimbus design tokens, with safe fallbacks when a
 * token is expressed in a color format Mermaid can't parse (e.g. oklch).
 */
export function getMermaidThemeVariables(): Record<string, string> {
	const isLight =
		document.documentElement.getAttribute("data-mode") !== "dark";
	const fontFamily = getFontFamily();
	const pageBg = getPageBackground();
	const accent = getThemeColor("--nb-primary", isLight ? "#ff4801" : "#ff6524");

	const lightThemeVars = {
		fontFamily,
		primaryColor: "#ffffff",
		primaryBorderColor: accent,
		primaryTextColor: "#1d1d1d",
		secondaryColor: "#f3f4f6",
		secondaryBorderColor: "#9ca3af",
		secondaryTextColor: "#1d1d1d",
		tertiaryColor: "#f3f4f6",
		tertiaryBorderColor: "#9ca3af",
		tertiaryTextColor: "#1d1d1d",
		lineColor: accent,
		textColor: "#1d1d1d",
		mainBkg: "#ffffff",
		errorBkgColor: "#fef2f2",
		errorTextColor: "#7f1d1d",
		edgeLabelBackground: pageBg,
		labelBackground: pageBg,
	};

	const darkThemeVars = {
		fontFamily,
		primaryColor: "#1f1f1f",
		primaryBorderColor: accent,
		primaryTextColor: "#f2f2f2",
		secondaryColor: "#262626",
		secondaryBorderColor: "#6b7280",
		secondaryTextColor: "#f2f2f2",
		tertiaryColor: "#262626",
		tertiaryBorderColor: "#6b7280",
		tertiaryTextColor: "#f2f2f2",
		lineColor: accent,
		textColor: "#f2f2f2",
		mainBkg: "#1f1f1f",
		background: "#0f0f0f",
		errorBkgColor: "#3c0501",
		errorTextColor: "#ffefee",
		edgeLabelBackground: pageBg,
		labelBackground: pageBg,
	};

	return isLight ? lightThemeVars : darkThemeVars;
}

export function initializeMermaid(
	mermaid: MermaidApi,
	overrides: MermaidConfig = {},
): void {
	const defaults: MermaidConfig = {
		startOnLoad: false,
		theme: "base",
		themeVariables: getMermaidThemeVariables(),
		flowchart: { htmlLabels: true, useMaxWidth: true, curve: "linear" },
	};

	mermaid.initialize({
		...defaults,
		...overrides,
		themeVariables: {
			...defaults.themeVariables,
			...overrides.themeVariables,
		},
		flowchart: {
			...defaults.flowchart,
			...(overrides.flowchart ?? {}),
		},
	});
}
