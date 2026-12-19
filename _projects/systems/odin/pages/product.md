---
layout: projects/odin/site
permalink: /product/
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
<div class="odin__cover odin__cover--product">
  <img class="odin__cover-photo" data-odin-src="sections.goal.image" data-odin-alt="sections.goal.image_alt">
<div class="ocs__split odin__opening-split odin__cover-words">
  <div class="ocs__stack">
    <p class="ocs__badge" data-odin-if="sections.opening.kicker" data-odin-text="sections.opening.kicker"></p>
    <h1 data-odin-text="sections.opening.title"></h1>
    <p class="ocs__lead" data-odin-text="sections.opening.text"></p>
    <p><a href="#odin-notice" data-odin-text="site.notice_short"></a></p>
    <p class="ocs__links" data-odin-if="pages.eye_test"><a class="ocs__btn medium accent" data-odin-route="pages.eye_test.name" data-odin-text="pages.eye_test.title"></a></p>
  </div>
  <figure>
    <img class="ocs__image-frame odin__eyes odin__loop-moving" data-odin-src="sections.opening.image" data-odin-alt="sections.opening.image_alt">
    <img class="ocs__image-frame odin__eyes odin__loop-still" data-odin-src="sections.still.image" data-odin-alt="sections.still.image_alt">
  </figure>
</div>
</div>
<section class="odin__section odin__band-section" aria-labelledby="odin-steps">
  <h2 id="odin-steps" data-odin-text="sections.steps.title"></h2>
  <ol class="odin__steps odin__steps--row" data-odin-each="sections.steps.items">
    <template>
      <li>
        <h3 data-odin-text="item.title"></h3>
        <p data-odin-text="item.text"></p>
      </li>
    </template>
  </ol>
</section>
<section class="odin__section odin__band-section" aria-labelledby="odin-measures">
  <div class="ocs__split odin__workbench odin__explorer" data-odin-explorer>
    <div class="ocs__stack ocs__stack--wide">
      <h2 id="odin-measures" data-odin-text="sections.measures.title"></h2>
      <p data-odin-text="sections.measures.text"></p>
      <ul class="odin__moves" data-odin-each="sections.measures.items">
        <template>
          <li>
            <button type="button" aria-pressed="false">
              <span class="odin__move-name" data-odin-text="item.title"></span>
              <span data-odin-text="item.text"></span>
            </button>
          </li>
        </template>
      </ul>
    </div>
    <div class="odin__eye-stage" aria-hidden="true"><span class="odin__eye odin__eye--big"><span class="odin__pupil" data-odin-pupil></span></span></div>
  </div>
</section>
<section class="odin__section" aria-labelledby="odin-features">
  <div class="ocs__split odin__split-center">
    <figure>
      <img class="ocs__image-frame" data-odin-src="sections.goal.image" data-odin-alt="sections.goal.image_alt">
    </figure>
    <div class="ocs__stack ocs__stack--wide">
      <h2 id="odin-features" data-odin-text="sections.features.title"></h2>
      <ul class="ocs__entity-list odin__pairs" data-odin-each="sections.features.items">
        <template>
          <li>
            <h3 data-odin-text="item.title"></h3>
            <p data-odin-text="item.text"></p>
          </li>
        </template>
      </ul>
    </div>
  </div>
</section>
<section class="odin__section odin__band-section odin__bold" aria-labelledby="odin-figures">
  <h2 id="odin-figures" data-odin-text="sections.statistics.title"></h2>
  <dl class="ocs__facts odin__figures" data-odin-each="sections.statistics.items">
    <template>
      <div>
        <dt data-odin-text="item.title"></dt>
        <dd data-odin-text="item.text"></dd>
      </div>
    </template>
  </dl>
  <p class="odin__aside" data-odin-text="sections.statistics.text"></p>
</section>
<section class="odin__section" aria-labelledby="odin-audience" data-odin-if="sections.buyers">
  <div class="ocs__stack">
    <h2 id="odin-audience" data-odin-text="sections.buyers.title"></h2>
    <p data-odin-if="sections.buyers.text" data-odin-text="sections.buyers.text"></p>
  </div>
  <ul class="odin__audience" data-odin-each="sections.buyers.items">
    <template>
      <li>
        <article class="ocs__card odin__audience-card">
          <h3 data-odin-text="item.title"></h3>
          <p data-odin-text="item.text"></p>
          <p class="ocs__links" data-odin-if="sections.buyers.action"><a class="ocs__btn medium accent fill" href="{{ site.odin.routes.contact | relative_url }}?topic=pilot" data-odin-if="sections.buyers.action" data-odin-text="sections.buyers.action"></a></p>
        </article>
      </li>
    </template>
  </ul>
  <div class="ocs__callout odin__audience-more" data-odin-if="sections.families">
    <h3 data-odin-text="sections.families.title"></h3>
    <p data-odin-text="sections.families.text"></p>
    <p class="ocs__links" data-odin-if="sections.families.action"><a class="ocs__btn medium accent" href="#odin-steps" data-odin-if="sections.families.action" data-odin-text="sections.families.action"></a></p>
  </div>
</section>
<section class="odin__section" aria-labelledby="odin-closing">
  <div class="ocs__split odin__split-lead">
    <h2 id="odin-closing" data-odin-text="sections.pitch.title"></h2>
    <div class="ocs__stack">
      <div class="ocs__stack" data-odin-paragraphs="sections.pitch.text"></div>
      <div class="ocs__links" data-odin-if="more">
        <div class="ocs__links" data-odin-each="more">
          <template>
            <a class="ocs__btn medium accent" data-odin-route="item.name" data-odin-text="item.title"></a>
          </template>
        </div>
      </div>
    </div>
  </div>
</section>
<section class="odin__section odin__band-section" aria-labelledby="odin-timeline" data-odin-if="sections.timeline">
  <div class="ocs__stack">
    <p class="ocs__badge" data-odin-if="sections.timeline.kicker" data-odin-text="sections.timeline.kicker"></p>
    <h2 id="odin-timeline" data-odin-text="sections.timeline.title"></h2>
    <p data-odin-text="sections.timeline.text"></p>
  </div>
  <ol class="odin__steps odin__steps--row" data-odin-each="sections.timeline.items">
    <template>
      <li>
        <h3 data-odin-text="item.title"></h3>
        <p data-odin-text="item.text"></p>
      </li>
    </template>
  </ol>
</section>
<aside class="ocs__callout odin__notice" id="odin-notice">
  <h2 data-odin-if="site.notice_title" data-odin-text="site.notice_title"></h2>
  <p data-odin-text="site.notice"></p>
</aside>
<!-- markdownlint-restore -->
