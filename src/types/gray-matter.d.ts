declare module "gray-matter" {
  interface GrayMatterFile {
    data: { [key: string]: any };
    content: string;
    excerpt?: string;
    orig: Buffer;
    language: string;
    matter: string;
    stringify(lang: string): string;
  }

  interface GrayMatterOption {
    parser?: (input: string) => any;
    eval?: boolean;
    excerpt?: boolean | ((file: GrayMatterFile, options: GrayMatterOption) => string);
    excerpt_separator?: string;
    engines?: { [key: string]: (input: string) => any };
    language?: string;
    delimiters?: string | [string, string];
  }

  function matter(
    input: string | Buffer,
    options?: GrayMatterOption
  ): GrayMatterFile;

  export = matter;
}
