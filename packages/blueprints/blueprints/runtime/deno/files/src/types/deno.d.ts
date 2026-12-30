// Only what the app uses, so `tsc` can check it without Deno's own types.
declare namespace Deno {
  function serve(
    options: { port: number },
    handler: (request: Request) => Response | Promise<Response>,
  ): unknown;
}
