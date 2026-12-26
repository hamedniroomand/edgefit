import postgres from 'postgres';

postgres('postgres://localhost/db', { ssl: 'require', sslnegotiation: 'direct' });
