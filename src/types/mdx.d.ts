declare module "*.mdx" {
  let MDXComponent: (props: Record<string, unknown>) => JSX.Element;
  export default MDXComponent;
}

declare module "@mdx-js/react" {
  import { ComponentType, ReactNode } from "react";

  export interface MDXProps {
    children: ReactNode;
  }

  export const MDXProvider: ComponentType<{
    components: Record<string, ComponentType<Record<string, unknown>>>;
    children: ReactNode;
  }>;
}
