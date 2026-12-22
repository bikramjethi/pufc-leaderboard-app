import { useBackgroundAudio } from "../../hooks/useBackgroundAudio.js";
import "./AudioToggle.css";

/**
 * The speaker button in the header: turns the background music on and off (see useBackgroundAudio).
 * Renders nothing until the audio file exists, so the header is unchanged while there is no audio.
 */
export const AudioToggle = () => {
  const { available, on, waiting, toggle } = useBackgroundAudio();
  if (!available) return null;
  return (
    <button
      type="button"
      className={`audio-toggle${waiting ? " audio-toggle--waiting" : ""}`}
      onClick={toggle}
      aria-pressed={on}
      aria-label="Background music"
      title={waiting ? "Tap anywhere to start the music" : on ? "Turn the music off" : "Turn the music on"}
    >
      <span aria-hidden="true">{on ? "🔊" : "🔇"}</span>
    </button>
  );
};
