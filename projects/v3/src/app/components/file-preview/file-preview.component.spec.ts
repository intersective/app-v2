import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { DomSanitizer } from '@angular/platform-browser';
import { IonicModule, ModalController } from '@ionic/angular/lazy';
import { FilePreviewComponent, resolvePreviewKind } from './file-preview.component';

describe('resolvePreviewKind', () => {
  it('uses the file name extension when the url has none', () => {
    expect(resolvePreviewKind(
      { name: 'diagram.png' },
      'https://files.example.test/abc123'
    )).toBe('image');
  });

  it('reads the extension from a signed url when the name has none', () => {
    expect(resolvePreviewKind(
      { name: 'photo' },
      'https://cdn.example.com/files/photo.PNG?token=1'
    )).toBe('image');
  });

  it('prefers a mime type over a mismatched extension', () => {
    expect(resolvePreviewKind(
      { name: 'file.bin', mimetype: 'image/jpeg' },
      'https://files.example.test/file.bin'
    )).toBe('image');
  });

  it('selects a native player for video and audio', () => {
    expect(resolvePreviewKind({ name: 'clip.mp4' }, 'https://files.example.test/noext')).toBe('video');
    expect(resolvePreviewKind({ name: 'talk.mp3' }, 'https://files.example.test/noext')).toBe('audio');
    expect(resolvePreviewKind({ name: 'clip.webm', type: 'video/webm' }, 'https://files.example.test/noext')).toBe('video');
  });

  it('keeps formats the browser cannot play out of the video element', () => {
    expect(resolvePreviewKind({ name: 'clip.mov' }, 'https://files.example.test/clip.mov')).toBe('unsupported');
    expect(resolvePreviewKind({ mimetype: 'video/quicktime' }, 'https://files.example.test/clip')).toBe('unsupported');
  });

  it('selects pdf, office, text, and html previews', () => {
    expect(resolvePreviewKind({ name: 'brief.pdf' }, 'https://files.example.test/abc')).toBe('pdf');
    expect(resolvePreviewKind({ name: 'slides.pptx' }, 'https://files.example.test/file.pdf')).toBe('office');
    expect(resolvePreviewKind({ name: 'notes.txt' }, 'https://files.example.test/abc')).toBe('text');
    expect(resolvePreviewKind({ name: 'page.html' }, 'https://files.example.test/abc')).toBe('html');
    expect(resolvePreviewKind(
      { mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
      'https://files.example.test/abc'
    )).toBe('office');
  });

  it('falls back when the type is unknown', () => {
    expect(resolvePreviewKind({ name: 'archive.zip' }, 'https://files.example.test/abc')).toBe('unsupported');
  });
});

describe('FilePreviewComponent', () => {
  const TEST_URL = 'https://www.practera.com';
  let component: FilePreviewComponent;
  let fixture: ComponentFixture<FilePreviewComponent>;
  let modalSpy: ModalController;
  let domSanitizerSpy: DomSanitizer;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [IonicModule, CommonModule],
      declarations: [FilePreviewComponent],
      providers: [
        ModalController,
        {
          provide: DomSanitizer,
          useValue: {
            sanitize: () => 'safeString',
            bypassSecurityTrustHtml: () => 'safeString',
            bypassSecurityTrustResourceUrl: () => 'safeString',
          },
        },
      ],
    });

    fixture = TestBed.createComponent(FilePreviewComponent);
    component = fixture.componentInstance;
    modalSpy = TestBed.inject(ModalController);
    domSanitizerSpy = TestBed.inject(DomSanitizer);
  });

  it('should created', () => {
    expect(component).toBeTruthy();
  });

  describe('download()', () => {
    it('should open and download from a URL', () => {
      spyOn(window, 'open');
      component.file = {
        url: TEST_URL
      };

      component.download();
      expect(window.open).toHaveBeenCalledWith(TEST_URL, '_system');
    });
  });

  describe('close()', () => {
    it('should close opened modal', () => {
      component.close();
      expect(modalSpy.dismiss).toHaveBeenCalled();
    });
  });

  describe('prepare()', () => {
    it('renders an image without fetching the file', async () => {
      const fetchSpy = spyOn(window, 'fetch');
      component.url = 'https://files.example.test/abc123';
      component.file = { name: 'cover.png', url: component.url };

      await component.ngOnInit();

      expect(component.kind).toBe('image');
      expect(component.previewSource).toBe(component.url);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('loads a pdf into a same-origin blob for the viewer', async () => {
      spyOn(URL, 'createObjectURL').and.returnValue('blob:pdf');
      spyOn(window, 'fetch').and.callFake(() => Promise.resolve(new Response('pdf-bytes')));
      spyOn(domSanitizerSpy, 'bypassSecurityTrustResourceUrl').and.returnValue('safe-pdf' as never);
      component.url = 'https://files.example.test/brief.pdf';
      component.file = { name: 'brief.pdf', url: component.url };

      await component.ngOnInit();

      expect(component.kind).toBe('pdf');
      expect(component.loading).toBeFalse();
      expect(component.loadFailed).toBeFalse();
      const blob = (URL.createObjectURL as jasmine.Spy).calls.mostRecent().args[0] as Blob;
      expect(blob.type).toBe('application/pdf');
      expect(domSanitizerSpy.bypassSecurityTrustResourceUrl).toHaveBeenCalledWith('blob:pdf');
      expect(component.safeResourceUrl as unknown as string).toBe('safe-pdf');
    });

    it('shows the unavailable state when a pdf cannot be fetched', async () => {
      spyOn(window, 'fetch').and.resolveTo(new Response('', { status: 403 }));
      component.url = 'https://files.example.test/brief.pdf';
      component.file = { name: 'brief.pdf', url: component.url };

      await component.ngOnInit();

      expect(component.loadFailed).toBeTrue();
      expect(component.loading).toBeFalse();
      expect(component.safeResourceUrl).toBeNull();
    });

    it('frames an office document through the office viewer', async () => {
      const source = 'https://files.example.test/slides.pptx?sig=1';
      spyOn(domSanitizerSpy, 'bypassSecurityTrustResourceUrl').and.returnValue('safe-office' as never);
      component.url = source;
      component.file = { name: 'slides.pptx', url: source };

      await component.ngOnInit();

      expect(component.kind).toBe('office');
      expect(domSanitizerSpy.bypassSecurityTrustResourceUrl).toHaveBeenCalledWith(
        `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(source)}`
      );
    });

    it('shows fetched text content', async () => {
      spyOn(window, 'fetch').and.resolveTo(new Response('hello preview'));
      component.url = 'https://files.example.test/notes.txt';
      component.file = { name: 'notes.txt', url: component.url };

      await component.ngOnInit();

      expect(component.kind).toBe('text');
      expect(component.textContent).toBe('hello preview');
      expect(component.loading).toBeFalse();
    });

    it('revokes the preview blob when the modal closes', async () => {
      spyOn(URL, 'createObjectURL').and.returnValue('blob:pdf');
      spyOn(URL, 'revokeObjectURL');
      spyOn(window, 'fetch').and.resolveTo(new Response(new Blob(['%PDF-1.4'], { type: 'application/pdf' })));
      component.url = 'https://files.example.test/brief.pdf';
      component.file = { name: 'brief.pdf', url: component.url };

      await component.ngOnInit();
      component.ngOnDestroy();

      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:pdf');
    });
  });
});
