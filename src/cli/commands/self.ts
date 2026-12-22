import { defineCommand } from '@triflarejs/libconsole';

export const selfCommand = defineCommand({
  name: 'self',
  description: 'Manage Fx versions and the launcher',
  usage: 'fx self <command> [options]',
  args: {
    args: { type: 'string', variadic: true, description: 'self subcommand arguments', required: false },
  },
  examples: ['fx self list', 'fx self install 3.0.0 --default', 'fx self default 3.0.0'],
  async run(ctx) {
    const { forwardSelf } = await import('../self.ts');
    const forwarded = Array.isArray(ctx.args.args) ? ctx.args.args : [];
    return forwardSelf(forwarded);
  },
});
