import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return the API landing page HTML', () => {
      const html = appController.getHome();
      expect(html).toContain('Yumuri Campamento');
      expect(html).toContain('/docs');
      expect(html).toContain('API Backend');
    });
  });
});
