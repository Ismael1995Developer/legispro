declare module "gray-matter" {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type MatterData = { [key: string]: any };

  interface GrayMatterFile {
    data: MatterData;
    content: string;
    excerpt?: string;
    orig: Buffer;
    language: string;
    matter: string;
    stringify(lang: string): string;
  }

  interface GrayMatterOption {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    parser?: (input: string) => any;
    eval?: boolean;
    excerpt?:
      | boolean
      | ((file: GrayMatterFile, options: GrayMatterOption) => string);
    excerpt_separator?: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    engines?: { [key: string]: (input: string) => any };
    language?: string;
    delimiters?: string | [string, string];
  }

  function matter(
    input: string | Buffer,
    options?: GrayMatterOption,
  ): GrayMatterFile;

  export = matter;
}
