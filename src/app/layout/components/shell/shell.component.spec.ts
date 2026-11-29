import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { RouterTestingModule } from '@angular/router/testing';
import { BehaviorSubject, of } from 'rxjs';
import { LoadingService } from '../../../core/services/loading.service';
import { SharedModule } from '../../../shared/shared.module';
import { LayoutService } from '../../services/layout.service';
import { ShellComponent } from './shell.component';

@Component({ selector: 'app-sidebar', template: '<div style="height: 10px"></div>', standalone: false })
class SidebarStubComponent {
  @Input() collapsed = false;
}

@Component({ selector: 'app-topbar', template: '<button class="toggle" (click)="toggleSidebar.emit()">toggle</button>', standalone: false })
class TopbarStubComponent {
  @Input() isHandset = false;
  @Input() collapsed = false;
  @Output() readonly toggleSidebar = new EventEmitter<void>();
}

/** The routed content follows the sidebar width in a real browser layout, in both directions. */
describe('ShellComponent', () => {
  let collapsed: BehaviorSubject<boolean>;
  let fixture: ComponentFixture<ShellComponent>;
  let noTransitions: HTMLStyleElement;

  beforeEach(() => {
    // Headless browsers do not reliably advance CSS transitions; the layout end state is what is checked here.
    noTransitions = document.createElement('style');
    noTransitions.textContent = '* { transition: none !important; }';
    document.head.appendChild(noTransitions);
    collapsed = new BehaviorSubject(false);
    TestBed.configureTestingModule({
      declarations: [ShellComponent, SidebarStubComponent, TopbarStubComponent],
      imports: [SharedModule, NoopAnimationsModule, RouterTestingModule],
      providers: [
        {
          provide: LayoutService,
          useValue: {
            isHandset$: of(false),
            collapsed$: collapsed.asObservable(),
            mobileOpen$: of(false),
            toggle: () => collapsed.next(!collapsed.value),
            closeMobile: () => undefined,
          },
        },
        { provide: LoadingService, useValue: { loading$: of(false) } },
      ],
    });
    fixture = TestBed.createComponent(ShellComponent);
    fixture.nativeElement.style.width = '1400px';
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    noTransitions.remove();
  });

  const settle = async (): Promise<void> => {
    // Let Material's debounced margin update (autosize) run.
    await new Promise((resolve) => setTimeout(resolve, 100));
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();
  };

  const layout = () => {
    const element = fixture.nativeElement as HTMLElement;
    const sidenav = element.querySelector('mat-sidenav') as HTMLElement;
    const content = element.querySelector('mat-sidenav-content') as HTMLElement;
    const page = element.querySelector('main.page') as HTMLElement;
    return {
      sidenav: Math.round(sidenav.getBoundingClientRect().width),
      contentLeft: Math.round(content.getBoundingClientRect().left - element.getBoundingClientRect().left),
      page: Math.round(page.getBoundingClientRect().width),
    };
  };

  it('starts with the content next to the expanded sidebar', async () => {
    await settle();

    const expanded = layout();
    expect(expanded.sidenav).toBe(248);
    expect(expanded.contentLeft).toBe(248);
  });

  it('widens the content when the sidebar collapses and narrows it again when it expands', async () => {
    await settle();
    const expanded = layout();

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button.toggle')!.click();
    fixture.detectChanges();
    await settle();
    const collapsedLayout = layout();

    expect(collapsedLayout.sidenav).toBe(68);
    expect(collapsedLayout.contentLeft).toBe(68);
    expect(collapsedLayout.page).toBe(expanded.page + 180);

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button.toggle')!.click();
    fixture.detectChanges();
    await settle();

    expect(layout()).toEqual(expanded);
  });

  it('sets the final content margin when the width transition of the drawer ends', () => {
    const container = fixture.debugElement.query((d) => d.name === 'mat-sidenav-container').componentInstance;
    const update = spyOn(container, 'updateContentMargins');
    const sidenav = (fixture.nativeElement as HTMLElement).querySelector('mat-sidenav')!;

    sidenav.dispatchEvent(new TransitionEvent('transitionend', { propertyName: 'transform' }));
    expect(update).not.toHaveBeenCalled();
    sidenav.dispatchEvent(new TransitionEvent('transitionend', { propertyName: 'width' }));
    expect(update).toHaveBeenCalledTimes(1);
  });
});
