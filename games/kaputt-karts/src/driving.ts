import { forwardSpeed, isAirborne, type Kart } from "./kart";
import { lateralOffset, type Track } from "./track";
import { formatTime } from "./progress";

export function drivingAids(track: Track, karts: Kart[], player: Kart) {
  const stuck = new Map<Kart, number>();
  const drafting = new Map<Kart, number>();
  let wrong = 0,
    message = "",
    remaining = 0;
  let hadGas = false,
    launch = false;
  function notice(text: string, duration = 1.5) {
    message = text;
    remaining = duration;
  }
  function countdown(gas: boolean, time: number) {
    if (gas && !hadGas && time <= 0.48 && time > 0) launch = true;
    if (!gas) launch = false;
    hadGas = gas;
    if (time <= 0 && launch) {
      player.boostSeconds = 1.1;
      notice("Perfect start!", 1.6);
    }
  }
  function update(delta: number) {
    remaining -= delta;
    for (const kart of karts) {
      const sample = track.samples[kart.trackIndex]!;
      const speed = kart.velocity.dot(sample.forward);
      if (kart === player) wrong = speed < -3 ? wrong + delta : 0;
      const lateral = Math.abs(lateralOffset(track, kart.position, kart.trackIndex));
      const onCut = track.cut.contains(kart.position, 1);
      const pinned = lateral > 9 && !onCut && speed < 7;
      const stranded = pinned || (!kart.isPlayer && speed < 2);
      const delay = stranded && !isAirborne(kart) && kart.spinSeconds <= 0 ? (stuck.get(kart) ?? 0) + delta : 0;
      stuck.set(kart, delay);
      if (delay > 1.3) {
        kart.position.copy(sample.point);
        kart.velocity.copy(sample.forward).multiplyScalar(13);
        kart.heading = Math.atan2(sample.forward.x, sample.forward.z);
        kart.steer = 0;
        kart.driftDirection = 0;
        kart.driftSeconds = 0;
        kart.starSeconds = Math.max(kart.starSeconds, 0.75);
        stuck.set(kart, 0);
        if (kart === player) notice("Back on track");
      }
      const towing =
        speed > 17 &&
        kart.boostSeconds === 0 &&
        forwardSpeed(kart) > 14 &&
        karts.some((other) => {
          if (other === kart || other.finishSeconds !== null) return false;
          const dx = other.position.x - kart.position.x,
            dz = other.position.z - kart.position.z;
          const distance = dx * sample.forward.x + dz * sample.forward.z;
          return distance > 3 && distance < 18 && Math.abs(dx * sample.right.x + dz * sample.right.z) < 2.7;
        });
      const charge = towing ? (drafting.get(kart) ?? 0) + delta : 0;
      if (charge >= 0.78) {
        kart.boostSeconds = 0.55;
        if (kart === player) notice("Slipstream!", 0.95);
      }
      drafting.set(kart, charge);
    }
  }
  function status() {
    if (wrong > 0.55) return "Wrong way!  ↶";
    if (remaining > 0) return message;
    if (player.empSeconds > 0) return "EMP · Power down";
    if (player.oilSeconds > 0) return "Oil · Low grip";
    if (player.shield || player.magnetSeconds > 0)
      return [player.shield ? "Shield" : "", player.magnetSeconds > 0 ? "Magnet " + Math.ceil(player.magnetSeconds) + "s" : ""]
        .filter(Boolean)
        .join(" + ");
    if ((drafting.get(player) ?? 0) > 0.22) return "Drafting…";
    if (track.cut.contains(player.position) && Math.abs(lateralOffset(track, player.position, player.trackIndex)) > 9) return "Shortcut!";
    return "";
  }
  return { countdown, update, status, lap: (lap: number, time: number) => notice("Lap " + lap + " · " + formatTime(time), 2.3) };
}
