import type { Page } from "@playwright/test";

/**
 * A build that can run a model, on a machine with room for both (moved out of
 * wizard-mock-shots.spec.ts for w3-setup D, which needs it in the checks too).
 * The shot harness has no such first-run scene, so the page's mocked Tauri
 * transport is wrapped before the harness installs it, and answers
 * `get_coach_capabilities` as a coach-llm build does. Nothing is on disk.
 */
export async function withModels(page: Page) {
  await page.addInitScript(() => {
    let inner: Record<string, unknown> | undefined;
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      configurable: true,
      get: () => inner,
      set(v: Record<string, unknown>) {
        inner = v;
        let real = v.invoke as ((cmd: string, args?: unknown, opts?: unknown) => Promise<unknown>) | undefined;
        Object.defineProperty(v, "invoke", {
          configurable: true,
          get: () =>
            real &&
            ((cmd: string, args?: unknown, opts?: unknown) =>
              cmd === "get_coach_capabilities"
                ? Promise.resolve({
                    llmCompiled: true,
                    modelResident: false,
                    loading: false,
                    backend: "vulkan",
                    modelName: null,
                    loadError: null,
                    brainDownloaded: false,
                    studioRecommended: true,
                    standardRecommended: true,
                    brainUpdateRecommended: false,
                  })
                : real!(cmd, args, opts)),
          set(f) {
            real = f;
          },
        });
      },
    });
  });
}
