import 'dotenv/config';

export const isProd = () => process.env.NODE_ENV === 'production';
