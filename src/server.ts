

import 'dotenv/config';
import express from 'express';
import routes from './routes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

const app = express();


app.use(express.json());
app.use(express.urlencoded({ extended: true }));


app.use('/api', routes);


app.use(notFoundHandler);
app.use(errorHandler);

export default app;
