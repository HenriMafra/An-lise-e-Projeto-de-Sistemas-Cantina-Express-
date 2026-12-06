// Variáveis do ambiente de teste (banco separado: cantina_test).
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/cantina_test';
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = TEST_DATABASE_URL;
process.env.JWT_SECRET = 'segredo-de-teste-com-mais-de-16-caracteres';
process.env.DOMINIOS_INSTITUCIONAIS = 'sempreceub.com,ceub.edu.br';
process.env.API_URL = 'http://api.teste';
process.env.WEB_URL = 'http://web.teste';
process.env.SMTP_URL = '';
