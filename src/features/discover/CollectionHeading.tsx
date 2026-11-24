import type {ReactNode} from 'react';
/** Page title block. `eyebrow` is accepted for old callers but no longer shown (Korean titles only). */
export function CollectionHeading({title,description,children}:{title:string;description?:string;eyebrow?:string;children?:ReactNode}){
 return <header className="collection-heading"><div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{children}</header>;
}
