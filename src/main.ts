import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = new DocumentBuilder()
    .setTitle('novacrust')
    .setDescription('A minimal viable fintech app')
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'Authorization',
        in: 'header',
      },
      'access-token',
    )
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/documentation', app, document);

  app.getHttpAdapter().get('/api/documentation-json', (req, res) => {
    res.json(document);
  });

  app.useGlobalPipes(new ValidationPipe());
  app.enableCors();
  await app.listen(3009);

  console.log('app is listening on 3009');
}
bootstrap();
