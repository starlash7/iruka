import { StoryImage } from '../media/StoryImage';
export function ChatImage({ url, alt }: { url: string; alt: string }) {
  return <StoryImage className="chat-scene-image" url={url} alt={alt} />;
}
