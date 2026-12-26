import { Sparkle } from '../../ui/icons';
import claude from '../../ui/logos/claude.svg';
import gemini from '../../ui/logos/gemini.svg';
import openai from '../../ui/logos/openai.svg';
import { modelMaker } from './modelMaker';
const logos = { claude, gemini, openai };
/** The maker's own logo beside the model's name, only to tell models apart. */
export function ModelLogo({ model }: { model: { id: string; name: string } }) {
  const maker = modelMaker(model);
  return maker ? (
    <img className="model-logo" src={logos[maker]} alt="" width="18" height="18" />
  ) : (
    <Sparkle size={18} />
  );
}
