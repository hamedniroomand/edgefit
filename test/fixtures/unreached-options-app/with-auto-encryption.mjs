import { MongoClient } from 'mongodb';

new MongoClient('mongodb://127.0.0.1', { autoEncryption: { keyVaultNamespace: 'a.b' } });
