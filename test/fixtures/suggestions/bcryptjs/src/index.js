import bcrypt from 'bcryptjs';

export default {
  async fetch() {
    const hash = await bcrypt.hash('secret', 10);
    return Response.json(await bcrypt.compare('secret', hash));
  },
};
