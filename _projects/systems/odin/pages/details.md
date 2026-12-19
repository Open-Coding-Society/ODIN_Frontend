---
layout: projects/odin/site
permalink: /details/
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{%- assign say = site.data.projects.odin.ui.details -%}
{%- comment -%} Everything about ODIN, the demo and this site on one page, in eight groups: each group's name on the left and its parts on the right on a wide screen, one column on a phone. A row of links at the top jumps to each group. A backend that still sends the page as one long guide gets that guide instead, as before. {%- endcomment %}
<header class="ocs__stack odin__page-head">
  <h1 data-odin-text="page.title"></h1>
  <p class="ocs__lead" data-odin-text="page.description"></p>
  <p><a href="#odin-notice" data-odin-text="site.notice_short"></a></p>
</header>
<nav class="odin__contents" aria-labelledby="odin-contents" data-odin-if="sections.overview">
  <h2 id="odin-contents">{{ say.contents | escape }}</h2>
  <ul class="ocs__links">
    <li><a class="ocs__btn small" href="#odin-details-odin">{{ say.group_odin | escape }}</a></li>
    <li data-odin-if="sections.steps"><a class="ocs__btn small" href="#odin-details-steps">{{ say.group_steps | escape }}</a></li>
    <li data-odin-if="sections.eyes"><a class="ocs__btn small" href="#odin-details-eyes" data-odin-text="sections.eyes.title"></a></li>
    <li data-odin-if="sections.research"><a class="ocs__btn small" href="#odin-details-research" data-odin-text="sections.research.title"></a></li>
    <li data-odin-if="sections.demo"><a class="ocs__btn small" href="#odin-details-demo">{{ say.group_demo | escape }}</a></li>
    <li data-odin-if="sections.data"><a class="ocs__btn small" href="#odin-details-data" data-odin-text="sections.data.title"></a></li>
    <li data-odin-if="sections.site"><a class="ocs__btn small" href="#odin-details-site" data-odin-text="sections.site.title"></a></li>
    <li data-odin-if="sections.funnel"><a class="ocs__btn small" href="#odin-details-marketing">{{ say.group_marketing | escape }}</a></li>
  </ul>
</nav>
<section class="odin__group" id="odin-details-odin" aria-labelledby="odin-details-odin-title" data-odin-if="sections.overview">
  <h2 id="odin-details-odin-title">{{ say.group_odin | escape }}</h2>
  <div class="ocs__stack">
    <h3 data-odin-text="sections.overview.title"></h3>
    <div class="ocs__stack odin__prose" data-odin-paragraphs="sections.overview.text"></div>
    <h3 data-odin-if="sections.headset" data-odin-text="sections.headset.title"></h3>
    <div class="ocs__stack odin__prose" data-odin-if="sections.headset" data-odin-paragraphs="sections.headset.text"></div>
    <h3 data-odin-if="sections.offer" data-odin-text="sections.offer.title"></h3>
    <dl class="ocs__facts" data-odin-if="sections.offer" data-odin-each="sections.offer.items">
      <template>
        <div>
          <dt data-odin-text="item.title"></dt>
          <dd data-odin-text="item.text"></dd>
        </div>
      </template>
    </dl>
  </div>
</section>
<section class="odin__group" id="odin-details-steps" aria-labelledby="odin-details-steps-title" data-odin-if="sections.steps">
  <h2 id="odin-details-steps-title">{{ say.group_steps | escape }}</h2>
  <ol class="odin__steps" data-odin-each="sections.steps.items">
    <template>
      <li>
        <h3 data-odin-text="item.title"></h3>
        <p data-odin-text="item.text"></p>
      </li>
    </template>
  </ol>
</section>
<section class="odin__group" id="odin-details-eyes" aria-labelledby="odin-details-eyes-title" data-odin-if="sections.eyes">
  <h2 id="odin-details-eyes-title" data-odin-text="sections.eyes.title"></h2>
  <div class="ocs__stack">
    <div class="ocs__stack odin__prose" data-odin-paragraphs="sections.eyes.text"></div>
    <dl class="ocs__facts" data-odin-each="sections.eyes.items">
      <template>
        <div>
          <dt data-odin-text="item.title"></dt>
          <dd data-odin-text="item.text"></dd>
        </div>
      </template>
    </dl>
  </div>
</section>
<section class="odin__group" id="odin-details-research" aria-labelledby="odin-details-research-title" data-odin-if="sections.research">
  <h2 id="odin-details-research-title" data-odin-text="sections.research.title"></h2>
  <div class="ocs__stack">
    <dl class="ocs__facts" data-odin-each="sections.research.items">
      <template>
        <div>
          <dt data-odin-text="item.title"></dt>
          <dd data-odin-text="item.text"></dd>
        </div>
      </template>
    </dl>
    <div class="ocs__stack odin__prose" data-odin-paragraphs="sections.research.text"></div>
  </div>
</section>
<section class="odin__group" id="odin-details-demo" aria-labelledby="odin-details-demo-title" data-odin-if="sections.demo">
  <h2 id="odin-details-demo-title">{{ say.group_demo | escape }}</h2>
  <div class="ocs__stack">
    <h3 data-odin-text="sections.demo.title"></h3>
    <div class="ocs__stack odin__prose" data-odin-paragraphs="sections.demo.text"></div>
    <dl class="ocs__facts" data-odin-each="sections.demo.items">
      <template>
        <div>
          <dt data-odin-text="item.title"></dt>
          <dd data-odin-text="item.text"></dd>
        </div>
      </template>
    </dl>
    <div class="ocs__callout odin__warning" role="note" data-odin-if="sections.warning">
      <h3 data-odin-text="sections.warning.title"></h3>
      <p data-odin-text="sections.warning.text"></p>
    </div>
  </div>
</section>
<section class="odin__group" id="odin-details-data" aria-labelledby="odin-details-data-title" data-odin-if="sections.data">
  <h2 id="odin-details-data-title" data-odin-text="sections.data.title"></h2>
  <div class="ocs__stack">
    <div class="ocs__stack odin__prose" data-odin-paragraphs="sections.data.text"></div>
    <dl class="ocs__facts" data-odin-each="sections.data.items">
      <template>
        <div>
          <dt data-odin-text="item.title"></dt>
          <dd data-odin-text="item.text"></dd>
        </div>
      </template>
    </dl>
  </div>
</section>
<section class="odin__group" id="odin-details-site" aria-labelledby="odin-details-site-title" data-odin-if="sections.site">
  <h2 id="odin-details-site-title" data-odin-text="sections.site.title"></h2>
  <div class="ocs__stack odin__prose" data-odin-paragraphs="sections.site.text"></div>
</section>
<section class="odin__group" id="odin-details-marketing" aria-labelledby="odin-details-marketing-title" data-odin-if="sections.funnel">
  <h2 id="odin-details-marketing-title">{{ say.group_marketing | escape }}</h2>
  <div class="ocs__stack">
    <h3 data-odin-if="sections.audience" data-odin-text="sections.audience.title"></h3>
    <dl class="ocs__facts" data-odin-if="sections.audience" data-odin-each="sections.audience.items">
      <template>
        <div>
          <dt data-odin-text="item.title"></dt>
          <dd data-odin-text="item.text"></dd>
        </div>
      </template>
    </dl>
    <h3 data-odin-if="sections.pillars" data-odin-text="sections.pillars.title"></h3>
    <dl class="ocs__facts" data-odin-if="sections.pillars" data-odin-each="sections.pillars.items">
      <template>
        <div>
          <dt data-odin-text="item.title"></dt>
          <dd data-odin-text="item.text"></dd>
        </div>
      </template>
    </dl>
    <h3 data-odin-if="sections.channels" data-odin-text="sections.channels.title"></h3>
    <dl class="ocs__facts" data-odin-if="sections.channels" data-odin-each="sections.channels.items">
      <template>
        <div>
          <dt data-odin-text="item.title"></dt>
          <dd data-odin-text="item.text"></dd>
        </div>
      </template>
    </dl>
    <h3 data-odin-text="sections.funnel.title"></h3>
    <p data-odin-text="sections.funnel.text"></p>
    <ol class="odin__steps" data-odin-each="sections.funnel.items">
      <template>
        <li>
          <h4 data-odin-text="item.title"></h4>
          <p data-odin-text="item.text"></p>
        </li>
      </template>
    </ol>
    <h3 data-odin-if="sections.metrics" data-odin-text="sections.metrics.title"></h3>
    <dl class="ocs__facts" data-odin-if="sections.metrics" data-odin-each="sections.metrics.items">
      <template>
        <div>
          <dt data-odin-text="item.title"></dt>
          <dd data-odin-text="item.text"></dd>
        </div>
      </template>
    </dl>
  </div>
</section>
<div class="ocs__stack odin__prose" data-odin-if="sections.guide" data-odin-each="sections.guide.items">
  <template>
    <section class="odin__section">
      <h2 data-odin-text="item.title"></h2>
      <div class="ocs__stack" data-odin-paragraphs="item.text"></div>
    </section>
  </template>
</div>
<nav class="odin__section ocs__grid ocs__grid--standard cols-2" aria-label="{{ site.data.projects.odin.ui.menu | escape }}">
  <div class="ocs__grid-cell" data-odin-if="pages.product">
    <a data-odin-route="pages.product.name" data-odin-text="pages.product.menu"></a>
  </div>
  <div class="ocs__grid-cell" data-odin-if="pages.marketing">
    <a data-odin-route="pages.marketing.name" data-odin-text="pages.marketing.menu"></a>
  </div>
</nav>
<aside class="ocs__callout odin__notice" id="odin-notice">
  <h2 data-odin-if="site.notice_title" data-odin-text="site.notice_title"></h2>
  <p data-odin-text="site.notice"></p>
</aside>
<!-- markdownlint-restore -->
