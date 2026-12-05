import type { Line } from "./campaign";
import { requireElement } from "./dom";

/** How fast a line of a cutscene types itself out. */
const CHARACTERS_PER_SECOND = 70;

/**
 * Plays a text cutscene over the game: one line at a time, each typing itself out under the
 * name of who says it. The game carries on underneath, so the player can keep driving or
 * walking. Continue (or Enter) finishes the line or moves to the next; Skip (or Esc) ends it.
 * Resolves when it is over. A cutscene with no lines resolves at once.
 */
export function playCutscene(heading: string, lines: Line[]): Promise<void> {
  const dialog = requireElement<HTMLDialogElement>("cutscene");
  const headingText = requireElement("cutscene-heading");
  const speakerText = requireElement("cutscene-speaker");
  const lineText = requireElement("cutscene-line");
  const progressText = requireElement("cutscene-progress");
  const continueButton = requireElement<HTMLButtonElement>("cutscene-continue");
  const skipButton = requireElement<HTMLButtonElement>("cutscene-skip");
  if (lines.length === 0) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let lineIndex = 0;
    let typingTimer = 0;
    let isTyping = false;

    function finish(): void {
      window.clearInterval(typingTimer);
      continueButton.removeEventListener("click", handleContinue);
      skipButton.removeEventListener("click", finish);
      window.removeEventListener("keydown", handleKey, true);
      dialog.close();
      resolve();
    }

    function showLine(): void {
      const { speaker, text } = lines[lineIndex];
      speakerText.textContent = speaker;
      progressText.textContent = `${lineIndex + 1} / ${lines.length}`;
      continueButton.textContent = lineIndex === lines.length - 1 ? "Done" : "Continue";
      // Screen readers get the whole line at once; only the visible text types out.
      lineText.setAttribute("aria-label", text);
      let shown = 0;
      isTyping = true;
      lineText.textContent = "";
      window.clearInterval(typingTimer);
      typingTimer = window.setInterval(() => {
        shown += 2;
        lineText.textContent = text.slice(0, shown);
        if (shown >= text.length) {
          window.clearInterval(typingTimer);
          isTyping = false;
        }
      }, 2000 / CHARACTERS_PER_SECOND);
    }

    function handleContinue(): void {
      if (isTyping) {
        window.clearInterval(typingTimer);
        lineText.textContent = lines[lineIndex].text;
        isTyping = false;
        return;
      }
      lineIndex += 1;
      if (lineIndex >= lines.length) {
        finish();
      } else {
        showLine();
      }
    }

    /**
     * Enter and Esc belong to the cutscene while it plays; every other key goes on to the
     * game. This listens before the game does, so Esc skips the cutscene instead of stopping.
     */
    function handleKey(event: KeyboardEvent): void {
      if (event.code === "Enter" || event.code === "NumpadEnter") {
        event.preventDefault();
        event.stopPropagation();
        handleContinue();
      } else if (event.code === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        finish();
      }
    }

    headingText.textContent = heading;
    continueButton.addEventListener("click", handleContinue);
    skipButton.addEventListener("click", finish);
    window.addEventListener("keydown", handleKey, true);
    // Not modal: the game underneath keeps its keys, so the player can drive on.
    dialog.show();
    showLine();
  });
}
