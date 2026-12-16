import firstUrl from "../assets/drale-1.ogg";
import secondUrl from "../assets/drale-2.ogg";
import thirdUrl from "../assets/drale-3.ogg";

const cooldownSeconds = 6;
const reactionDelaySeconds = 0.14;

export function createReactions(context: AudioContext, output: AudioNode) {
  const clips: AudioBuffer[] = [];
  let previous: AudioBuffer | undefined;
  let nextAllowed = 0;

  async function load(url: string) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(response.statusText);
    clips.push(await context.decodeAudioData(await response.arrayBuffer()));
  }

  for (const url of [firstUrl, secondUrl, thirdUrl]) {
    void load(url).catch((error: unknown) =>
      console.warn("Could not load kart reaction", url, error),
    );
  }

  return () => {
    const now = context.currentTime;
    if (now < nextAllowed || context.state !== "running") return;

    const choices = clips.filter((clip) => clip !== previous);
    const clip =
      choices[Math.floor(Math.random() * choices.length)] ?? clips[0];
    if (!clip) return;

    const source = context.createBufferSource();
    source.buffer = clip;
    source.connect(output);
    // Let the impact come through before the driver responds.
    source.start(now + reactionDelaySeconds);
    previous = clip;
    nextAllowed = now + cooldownSeconds;
  };
}
