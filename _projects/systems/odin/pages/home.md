---
layout: projects/odin/site
permalink: /
odin_borrow: [product, contact]
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
<div class="odin__cover odin__hero">
  <img class="odin__cover-photo" data-odin-src="sections.welcome.image" data-odin-alt="sections.welcome.image_alt">
  <div class="ocs__split odin__hero-inner">
    <div class="ocs__stack">
      <h1 class="odin__visually-hidden" data-odin-text="sections.welcome.title"></h1>
      <p class="odin__hero-kicker" data-odin-if="sections.welcome.kicker" data-odin-text="sections.welcome.kicker"></p>
      <div class="ocs__stack odin__hero-mission" data-odin-paragraphs="from.product.goal.text"></div>
      <p class="ocs__links odin__hero-links">
        <a class="ocs__btn large accent fill" data-odin-route="pages.product.name" data-odin-text="sections.explore.title"></a>
        <a class="ocs__btn large accent" data-odin-route="pages.about.name" data-odin-if="sections.welcome.action" data-odin-text="sections.welcome.action"></a>
      </p>
    </div>
    <div class="odin__gaze odin__gaze--hero" data-odin-gaze aria-hidden="true"><span class="odin__eye"><span class="odin__pupil" data-odin-pupil></span></span><span class="odin__eye"><span class="odin__pupil" data-odin-pupil></span></span></div>
  </div>
</div>
<section class="odin__section odin__band-section odin__explore" id="odin-explore" aria-labelledby="odin-explore-title">
  <h2 id="odin-explore-title" data-odin-text="sections.explore.title"></h2>
  <ul class="odin__hubs" data-odin-if="hubs" data-odin-each="hubs">
    <template>
      <li>
        <a class="ocs__nav-card" data-odin-route="item.name">
          <span class="odin__hub-icon" aria-hidden="true"></span>
          <span class="ocs__nav-card-title" data-odin-text="item.title"></span>
          <span class="ocs__text" data-odin-if="item.description" data-odin-text="item.description"></span>
        </a>
      </li>
    </template>
  </ul>
</section>
<section class="odin__section" aria-labelledby="odin-proof" data-odin-if="sections.proof">
  <div class="odin__proof">
    <div class="ocs__stack">
      <p class="odin__approach-kicker" data-odin-if="sections.proof.kicker" data-odin-text="sections.proof.kicker"></p>
      <h2 class="odin__proof-figure" id="odin-proof" data-odin-text="sections.proof.title"></h2>
    </div>
    <div class="ocs__stack odin__proof-text" data-odin-paragraphs="sections.proof.text"></div>
    <div class="ocs__stack odin__proof-partner" data-odin-if="from.contact.evonexus.image_link">
      <p class="odin__approach-kicker" data-odin-if="sections.partner.text" data-odin-text="sections.partner.text"></p>
      <p class="odin__partner">
        <a data-odin-href="from.contact.evonexus.image_link">
          <img class="odin__partner-logo" data-odin-src="from.contact.evonexus.image" data-odin-alt="from.contact.evonexus.image_alt">
        </a>
      </p>
    </div>
  </div>
</section>
<section class="odin__section odin__band-section" id="odin-steps" aria-labelledby="odin-steps-title">
  <h2 id="odin-steps-title" data-odin-text="from.product.steps.title"></h2>
  <ol class="odin__steps odin__steps--row odin__steps--plain" data-odin-each="from.product.steps.items">
    <template>
      <li>
        <h3 data-odin-text="item.title"></h3>
        <p data-odin-text="item.text"></p>
      </li>
    </template>
  </ol>
</section>
<!-- markdownlint-restore -->
