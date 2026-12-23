import { voiceFor } from '@brick-workshop/audio/voice';
import { chime } from '@brick-workshop/game/chime.ts';
import { GANGS, memberId } from '../gangs.ts';
import type { Moment, Town } from './useTown.ts';

/** The gangs’ corners: warnings, takings, and who turns on whom. */
export function useCorners(town: Town) {
  const { host, earn, show, changed, state } = town;
  const stepCorners = ({ at, vehicle }: Moment, delta: number) => {
    const { corners } = state;
    const news = corners.step(delta, vehicle ? null : at);
    if (!news) return;
    const gang = GANGS[news.turf.gang];
    if (news.kind === 'pay') {
      earn(news.studs!);
      chime('all');
      return show({
        title: `${news.studs} studs`,
        text: `Takings from ${news.turf.name}.`,
        tone: 'good',
      });
    }
    if (news.kind === 'warn') {
      const voice = voiceFor(news.turf.x, gang.voice);
      const line = gang.warnings[news.turf.x % gang.warnings.length]!;
      return host.speak(memberId(news.turf.id, 0), gang.name, line, voice);
    }
    changed();
    show({
      title: gang.name,
      text: 'You were asked to walk on. Now they are going to help you.',
      tone: 'bad',
    });
  };

  return { stepCorners };
}
