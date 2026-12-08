import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { AchievementPopUpComponent } from './achievement-pop-up.component';
import { ModalController } from '@ionic/angular/lazy';
import { UtilsService } from '@v3/services/utils.service';

class AchievementModalPage {
  fixture: ComponentFixture<AchievementPopUpComponent>;

  constructor(fixture: ComponentFixture<AchievementPopUpComponent>) {
    this.fixture = fixture;
  }

  get details() {
    return this.query<HTMLElement>('.details-container');
  }
  //// query helpers ////
  private query<T>(selector: string): T {
    return this.fixture.nativeElement.querySelector(selector);
  }
  private queryAll<T>(selector: string): T[] {
    return this.fixture.nativeElement.querySelectorAll(selector);
  }
}

describe('AchievementPopUpComponent', () => {
  let component: AchievementPopUpComponent;
  let fixture: ComponentFixture<AchievementPopUpComponent>;
  let modalCtrlSpy: jasmine.SpyObj<ModalController>;

  // Set achievement immediately after component creation, before any Zone-triggered
  // auto CD pass can run (waitForAsync + compileComponents resolving can trigger one).
  // This ensures the initial LView snapshot for achievement?.name is always 'achieve',
  // so no test's detectChanges() call sees a null → 'achieve' transition (NG0100).
  const defaultAchievement = {
    id: 1,
    name: 'achieve',
    description: '',
    type: 'badge',
    badge: 'badge',
  };

  beforeEach(waitForAsync(() => {
    modalCtrlSpy = jasmine.createSpyObj('ModalController', ['dismiss']);
    const utils = new UtilsService(document, undefined, undefined, undefined);
    spyOn(utils, 'isMobile').and.returnValue(false);

    TestBed.configureTestingModule({
      declarations: [ AchievementPopUpComponent ],
      schemas: [ CUSTOM_ELEMENTS_SCHEMA ],
      providers: [
        {
          provide: ModalController,
          useValue: modalCtrlSpy
        },
        {
          provide: UtilsService,
          useValue: utils
        },
      ],
    })
    .compileComponents();

    fixture = TestBed.createComponent(AchievementPopUpComponent);
    component = fixture.componentInstance;
    component.achievement = { ...defaultAchievement };
  }));

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeDefined();
  });

  it('loads the default badge image relative to the localized app', () => {
    fixture.detectChanges();

    const image: HTMLImageElement = fixture.nativeElement.querySelector('#achievement-image');
    expect(image.getAttribute('src')).toBe('assets/achievement-popup-default.svg');
  });

  it('decodes the badge name in the earned notification and its accessibility text', () => {
    const popup = TestBed.createComponent(AchievementPopUpComponent);
    popup.componentInstance.type = 'notification';
    popup.componentInstance.achievement = { ...defaultAchievement, name: 'test &amp; badge' };
    popup.detectChanges();

    const content: HTMLElement = popup.nativeElement;
    expect(content.querySelector('.description').textContent).toBe('test & badge');
    expect(content.querySelector('h2').textContent).toBe('test & badge');
    expect(content.querySelector('img').alt).toBe('test & badge');
  });

  it('decodes the badge name in the experience details and its accessible label', () => {
    const popup = TestBed.createComponent(AchievementPopUpComponent);
    popup.componentInstance.achievement = { ...defaultAchievement, name: 'test &amp; badge' };
    popup.detectChanges();

    const title: HTMLElement = popup.nativeElement.querySelector('p.headline-6');
    expect(title.textContent).toBe('test & badge');
    expect(title.getAttribute('aria-label')).toBe('test & badge');
  });

  function badgeText(type: string, points: number | undefined, hideName?: boolean): string {
    const popup = TestBed.createComponent(AchievementPopUpComponent);
    popup.componentInstance.type = type;
    popup.componentInstance.achievement = { ...defaultAchievement, points };
    popup.componentInstance.hideName = hideName;
    popup.detectChanges();
    return new AchievementModalPage(popup).details.textContent;
  }

  it('shows points in the earned-badge notification', () => {
    expect(badgeText('notification', 10)).toMatch(/10\s+points!/);
  });

  it('shows a single point in the badge details', () => {
    expect(badgeText('', 1)).toMatch(/1\s+point!/);
  });

  for (const points of [0, undefined]) {
    it(`omits points from the notification when points are ${points}`, () => {
      expect(badgeText('notification', points)).not.toMatch(/\b\d+\s+points?!/);
    });
  }

  it('omits points when the badge name is hidden', () => {
    expect(badgeText('notification', 10, true)).not.toMatch(/10\s+points!/);
  });

  describe('ionViewDidEnter()', () => {
    // detectChanges() runs here after achievement is already set (from outer beforeEach),
    // so NG0100 cannot occur. The .el mocks are required because CUSTOM_ELEMENTS_SCHEMA
    // returns an ElementRef for ion-content / ion-button (no Ionic directive wrapper),
    // while ionViewDidEnter() accesses the Ionic-specific .el property.
    beforeEach(waitForAsync(() => {
      fixture.detectChanges();
      return fixture.whenStable().then(() => {
        component.achievementBadgePopup = {
          el: fixture.nativeElement.querySelector('ion-content'),
        } as any;
        component.dismissButton = {
          el: fixture.nativeElement.querySelector('ion-button[dismiss]') ||
              fixture.nativeElement.querySelector('ion-button'),
        } as any;
      });
    }));

    it('should prepare accessibility controls', () => {
      component.ionViewDidEnter();
      const event = new KeyboardEvent('keydown', {
        code: 'Tab',
        key: 'Tab',
      });

      spyOn(component.achievementName.nativeElement, 'focus');
      spyOn(component.badgeImage.nativeElement, 'focus');
      spyOn(component.dismissButton.el, 'focus');

      component.achievementBadgePopup.el.dispatchEvent(event);
      expect(component.achievementName.nativeElement.focus).toHaveBeenCalled();

      component.achievementBadgePopup.el.dispatchEvent(event);
      expect(component.dismissButton.el.focus).toHaveBeenCalled();

      component.achievementBadgePopup.el.dispatchEvent(event);
      expect(component.badgeImage.nativeElement.focus).toHaveBeenCalled();
    });

    it('should not trigger "navigation" if no tab pressed', () => {
      component.ionViewDidEnter();
      const event = new KeyboardEvent('keydown', {
        code: 'Shift',
        key: 'Shift',
      });

      spyOn(component.achievementName.nativeElement, 'focus');
      spyOn(component.badgeImage.nativeElement, 'focus');
      spyOn(component.dismissButton.el, 'focus');

      component.achievementBadgePopup.el.dispatchEvent(event);
      expect(component.achievementName.nativeElement.focus).not.toHaveBeenCalled();
      expect(component.badgeImage.nativeElement.focus).not.toHaveBeenCalled();
      expect(component.dismissButton.el.focus).not.toHaveBeenCalled();
    });
  });

  describe('confirm()', () => {
    it('should dismiss with Enter/Space', () => {
      // Directly replace the component's modalController with a spy to bypass any
      // DI override issues where Ionic's root provider may win over the TestBed provider.
      const dismissSpy = jasmine.createSpy('dismiss');
      (component as any).modalController = { dismiss: dismissSpy };

      component.confirmed(new KeyboardEvent('keydown', { key: 'Enter' }));
      component.confirmed(new KeyboardEvent('keydown', { key: ' ' }));
      expect(dismissSpy).toHaveBeenCalledTimes(2);
    });

    it('should not dismiss with keyboardEvent', () => {
      fixture.detectChanges();
      component.confirmed(new KeyboardEvent('keydown', {
        key: 'Tab',
        code: 'Tab',
      }));
      expect(modalCtrlSpy.dismiss).not.toHaveBeenCalledWith(3);
    });
  });
});
