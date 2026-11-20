let dialog: HTMLDialogElement | null = null;
let currentIndex = -1;
let closeTimer: ReturnType<typeof setTimeout> | undefined;

function getImages(): HTMLImageElement[] {
	return Array.from(
		document.querySelectorAll<HTMLImageElement>(".docs-content img"),
	).filter(
		(img) =>
			!img.closest("a") && !img.hasAttribute("data-image-zoom-ignore"),
	);
}

function getDialog(): HTMLDialogElement {
	if (dialog) return dialog;

	const d = document.createElement("dialog");
	d.className = "image-zoom-dialog";
	d.setAttribute("aria-label", "Image preview");
	d.innerHTML = `
		<div class="image-zoom-body">
			<img class="image-zoom-image" alt="" />
			<p class="image-zoom-caption" hidden></p>
		</div>
		<span class="image-zoom-counter" aria-live="polite" hidden></span>
		<button class="image-zoom-close" type="button" aria-label="Close">
			<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
				<line x1="18" y1="6" x2="6" y2="18"></line>
				<line x1="6" y1="6" x2="18" y2="18"></line>
			</svg>
		</button>
		<button class="image-zoom-prev" type="button" aria-label="Previous image" hidden>
			<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
				<polyline points="15 18 9 12 15 6"></polyline>
			</svg>
		</button>
		<button class="image-zoom-next" type="button" aria-label="Next image" hidden>
			<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
				<polyline points="9 18 15 12 9 6"></polyline>
			</svg>
		</button>
	`;

	d.addEventListener("click", (event) => {
		if (event.target === d) closeWithAnimation();
	});
	d.querySelector(".image-zoom-close")?.addEventListener("click", closeWithAnimation);
	d.querySelector(".image-zoom-prev")?.addEventListener("click", () =>
		show(currentIndex - 1),
	);
	d.querySelector(".image-zoom-next")?.addEventListener("click", () =>
		show(currentIndex + 1),
	);
	d.addEventListener("cancel", (event) => {
		event.preventDefault();
		closeWithAnimation();
	});
	d.addEventListener("close", () => {
		document.documentElement.style.overflow = "";
		currentIndex = -1;
	});

	document.body.appendChild(d);
	dialog = d;
	return d;
}

function show(index: number): void {
	const d = getDialog();
	const images = getImages();
	if (images.length === 0) return;

	const next = ((index % images.length) + images.length) % images.length;
	currentIndex = next;
	const source = images[next];

	const preview = d.querySelector<HTMLImageElement>(".image-zoom-image");
	if (preview) {
		preview.src = source.currentSrc || source.src;
		preview.alt = source.alt || "";
	}

	const caption = d.querySelector<HTMLElement>(".image-zoom-caption");
	if (caption) {
		const label = source.alt.trim();
		caption.textContent = label;
		caption.hidden = !label;
	}

	const counter = d.querySelector<HTMLElement>(".image-zoom-counter");
	if (counter) {
		counter.textContent = `${next + 1} / ${images.length}`;
		counter.hidden = images.length < 2;
	}

	const multiple = images.length > 1;
	d.querySelector<HTMLElement>(".image-zoom-prev")?.toggleAttribute(
		"hidden",
		!multiple,
	);
	d.querySelector<HTMLElement>(".image-zoom-next")?.toggleAttribute(
		"hidden",
		!multiple,
	);
}

function openImage(source: HTMLImageElement): void {
	const d = getDialog();
	const images = getImages();
	const index = images.indexOf(source);
	if (index === -1) return;

	show(index);
	document.documentElement.style.overflow = "hidden";
	if (!d.open) d.showModal();
	d.querySelector<HTMLButtonElement>(".image-zoom-close")?.focus({
		preventScroll: true,
	});
}

function closeWithAnimation(): void {
	const d = dialog;
	if (!d?.open || d.classList.contains("closing")) return;

	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
		document.documentElement.style.overflow = "";
		d.close();
		return;
	}

	d.classList.add("closing");

	let finished = false;
	const finish = () => {
		if (finished) return;
		finished = true;
		if (closeTimer) clearTimeout(closeTimer);
		d.classList.remove("closing");
		document.documentElement.style.overflow = "";
		d.close();
	};

	d.addEventListener(
		"animationend",
		(event) => {
			if (event.target === d) finish();
		},
		{ once: true },
	);
	closeTimer = setTimeout(finish, 250);
}

function setupImages(): void {
	for (const img of document.querySelectorAll<HTMLImageElement>(
		".docs-content img",
	)) {
		if (img.closest("a") || img.hasAttribute("data-image-zoom-ignore")) {
			continue;
		}
		if (!img.hasAttribute("tabindex")) img.tabIndex = 0;
		if (!img.hasAttribute("role")) img.setAttribute("role", "button");
		if (!img.hasAttribute("aria-label")) {
			const label = img.alt.trim();
			img.setAttribute(
				"aria-label",
				label ? `View ${label} full size` : "View image full size",
			);
		}
	}
}

document.addEventListener("click", (event) => {
	const target = event.target;
	if (!(target instanceof Element)) return;

	const img = target.closest(".docs-content img");
	if (!(img instanceof HTMLImageElement)) return;
	if (img.closest("a") || img.hasAttribute("data-image-zoom-ignore")) return;

	event.preventDefault();
	openImage(img);
});

document.addEventListener("keydown", (event) => {
	if (dialog?.open) {
		if (event.key === "ArrowLeft") {
			event.preventDefault();
			show(currentIndex - 1);
		} else if (event.key === "ArrowRight") {
			event.preventDefault();
			show(currentIndex + 1);
		}
		return;
	}

	const target = event.target;
	if (!(target instanceof HTMLImageElement)) return;
	if (!target.matches(".docs-content img")) return;
	if (event.key === "Enter" || event.key === " ") {
		event.preventDefault();
		openImage(target);
	}
});

setupImages();

export {};
