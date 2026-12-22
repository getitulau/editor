// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Fresh models for command tests. The paragraph has several style runs and the list spans
 * multiple levels. Each call builds new ranges so edits in one test cannot affect another.
 */
import {BranchNodeModel, NodeModel} from '../../src/typedefs.ts';
import type {ParagraphModel} from '../../src/typedefs.ts';

/** A justified paragraph with several fonts, highlights and strikethroughs. */
export function getTestParagraphModel(): ParagraphModel {
  return Object.assign(new NodeModel(), {
    nodeType: 'paragraph',
    content: {
      text: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
          + 'Pellentesque interdum dapibus pharetra. Aliquam erat '
          + 'volutpat. Curabitur eget nunc turpis. Sed vulputate tincidunt '
          + 'mauris a rhoncus. Nullam at euismod est, vel congue neque. '
          + 'Vestibulum ante ipsum primis in faucibus orci luctus et '
          + 'ultrices posuere cubilia Curae; Vestibulum justo dui, posuere '
          + 'non tincidunt sit amet, tristique non tellus. Sed malesuada, '
          + 'diam non efficitur maximus, felis metus pellentesque velit, '
          + 'in tempor dolor metus vitae metus. Proin consectetur massa ut '
          + 'lorem auctor, eget porttitor elit tincidunt. Nunc risus nisl, '
          + 'scelerisque a elit blandit, faucibus gravida tellus. Proin '
          + 'sed neque in urna fermentum pretium eget ut dolor. Nunc non '
          + 'aliquet justo, tincidunt pharetra sapien. Sed fermentum '
          + 'fermentum dolor, consectetur iaculis orci finibus et. Cras '
          + 'efficitur scelerisque ante, elementum ornare mauris blandit '
          + 'at. Vivamus non massa ac turpis congue tristique vitae ac '
          + 'nibh. Integer iaculis massa et risus iaculis luctus. Aenean '
          + 'suscipit finibus libero vel porta. Quisque erat dolor, '
          + 'ultricies vitae mi vel, vulputate interdum lacus. Proin nibh '
          + 'massa, consectetur et velit vitae, tincidunt elementum '
          + 'mauris. Morbi volutpat posuere.',
      styles: {
        backgroundColor: [
          {
            color: '#F4CCCC',
            offsets: [
              {start: 28, end: 56},
              {start: 632, end: 660}
            ]
          }
        ],
        strikethrough: [
          {
            offsets: [
              {start: 610, end: 615},
              {start: 6, end: 11},
              {start: 40, end: 75},
              {start: 644, end: 679}
            ]
          }
        ],
        font: [
          {
            variation: 'Liberation Sans:i7',
            size: '8',
            offsets: [{start: 0, end: 150}]
          },
          {
            variation: 'Liberation Sans:i4',
            size: '8',
            offsets: [{start: 604, end: 754}]
          },
          {
            variation: 'Roboto:i4',
            size: '10',
            offsets: [
              {start: 150, end: 250},
              {start: 754, end: 854},
              {start: 1207, end: 1208}
            ]
          },
          {
            variation: 'Liberation Mono:i7',
            size: '17',
            offsets: [{start: 250, end: 604}]
          },
          {
            variation: 'Liberation Mono:i4',
            size: '14.5',
            offsets: [{start: 854, end: 1207}]
          }
        ]
      },
      nodeStyles: {
        textAlign: 'justify',
        indent: 100
      },
    }
  } satisfies ParagraphModel);
}

/** A list with styled items at several depths. */
export function getTestListModel(): BranchNodeModel {
  return Object.assign(new BranchNodeModel(), {
    nodeType: 'list',
    nodeStyles: {
      indent: 0
    },
    childNodes: [
      {
        nodeType: 'list-item',
        content: {
          text: '1. First list item.',
          nodeStyles: {
            textAlign: 'left'
          },
          styles: {
            font: [
              {
                variation: 'DejaVu Sans:n4',
                size: '14',
                offsets: [{start: 0, end: 19}]
              }
            ]
          }
        }
      },
      {
        nodeType: 'list',
        childNodes: [
          {
            nodeType: 'list-item',
            content: {
              text: '2. First list item.',
              nodeStyles: {
                textAlign: 'left'
              },
              styles: {
                font: [
                  {
                    variation: 'DejaVu Sans:n4',
                    size: '14',
                    offsets: [{start: 0, end: 19}]
                  }
                ]
              }
            }
          },
          {
            nodeType: 'list-item',
            content: {
              text: '3. Second list item.',
              nodeStyles: {
                textAlign: 'left'
              },
              styles: {
                font: [
                  {
                    variation: 'DejaVu Sans:n4',
                    size: '14',
                    offsets: [{start: 0, end: 20}]
                  }
                ]
              }
            }
          },
          {
            nodeType: 'list-item',
            content: {
              text: '4. Third list item.',
              nodeStyles: {
                textAlign: 'left'
              },
              styles: {
                font: [
                  {
                    variation: 'DejaVu Sans:n4',
                    size: '14',
                    offsets: [{start: 0, end: 19}]
                  }
                ]
              }
            }
          },
          {
            nodeType: 'list-item',
            content: {
              text: '5. First list item.',
              nodeStyles: {
                textAlign: 'left'
              },
              styles: {
                font: [
                  {
                    variation: 'DejaVu Sans:n4',
                    size: '14',
                    offsets: [{start: 0, end: 19}]
                  }
                ]
              }
            }
          },
          {
            nodeType: 'list-item',
            content: {
              text: '6. Second list item.',
              nodeStyles: {
                textAlign: 'left'
              },
              styles: {
                font: [
                  {
                    variation: 'DejaVu Sans:n4',
                    size: '14',
                    offsets: [{start: 0, end: 20}]
                  }
                ]
              }
            }
          },
          {
            nodeType: 'list-item',
            content: {
              text: '7. Third list item.',
              nodeStyles: {
                textAlign: 'left'
              },
              styles: {
                font: [
                  {
                    variation: 'DejaVu Sans:n4',
                    size: '14',
                    offsets: [{start: 0, end: 19}]
                  }
                ]
              }
            }
          }
        ]
      },
      {
        nodeType: 'list-item',
        content: {
          text: '8. Second list item.',
          nodeStyles: {
            textAlign: 'left'
          },
          styles: {
            font: [
              {
                variation: 'DejaVu Sans:n4',
                size: '14',
                offsets: [{start: 0, end: 20}]
              }
            ]
          }
        }
      },
      {
        nodeType: 'list-item',
        content: {
          text: '9. Third list item.',
          nodeStyles: {
            textAlign: 'left'
          },
          styles: {
            font: [
              {
                variation: 'DejaVu Sans:n4',
                size: '14',
                offsets: [{start: 0, end: 19}]
              }
            ]
          }
        }
      },
      {
        nodeType: 'list-item',
        content: {
          text: '10. First list item.',
          nodeStyles: {
            textAlign: 'left'
          },
          styles: {
            font: [
              {
                variation: 'DejaVu Sans:n4',
                size: '14',
                offsets: [{start: 0, end: 20}]
              }
            ]
          }
        }
      },
      {
        nodeType: 'list',
        childNodes: [
          {
            nodeType: 'list-item',
            content: {
              text: '11. First list item.',
              nodeStyles: {
                textAlign: 'left'
              },
              styles: {
                font: [
                  {
                    variation: 'DejaVu Sans:n4',
                    size: '14',
                    offsets: [{start: 0, end: 20}]
                  }
                ]
              }
            }
          },
          {
            nodeType: 'list-item',
            content: {
              text: '12. Second list item.',
              nodeStyles: {
                textAlign: 'left'
              },
              styles: {
                font: [
                  {
                    variation: 'DejaVu Sans:n4',
                    size: '14',
                    offsets: [{start: 0, end: 21}]
                  }
                ]
              }
            }
          },
          {
            nodeType: 'list-item',
            content: {
              text: '13. Third list item.',
              nodeStyles: {
                textAlign: 'left'
              },
              styles: {
                font: [
                  {
                    variation: 'DejaVu Sans:n4',
                    size: '14',
                    offsets: [{start: 0, end: 20}]
                  }
                ]
              }
            }
          },
          {
            nodeType: 'list',
            childNodes: [
              {
                nodeType: 'list-item',
                content: {
                  text: '14. First list item.',
                  nodeStyles: {
                    textAlign: 'left'
                  },
                  styles: {
                    font: [
                      {
                        variation: 'DejaVu Sans:n4',
                        size: '14',
                        offsets: [{start: 0, end: 20}]
                      }
                    ]
                  }
                }
              },
              {
                nodeType: 'list-item',
                content: {
                  text: '15. Second list item.',
                  nodeStyles: {
                    textAlign: 'left'
                  },
                  styles: {
                    font: [
                      {
                        variation: 'DejaVu Sans:n4',
                        size: '14',
                        offsets: [{start: 0, end: 21}]
                      }
                    ]
                  }
                }
              },
              {
                nodeType: 'list-item',
                content: {
                  text: '16. Nunc iaculis orci justo. Morbi id ex erat. Donec vel est in diam cursus porta vel non '
                      + 'sapien. Morbi vulputate sed arcu quis gravida. Curabitur ac varius urna. In neque lectus, '
                      + 'finibus id tortor a, vestibulum ornare dui. Maecenas sed commodo tortor. Maecenas orci '
                      + 'nisl, maximus eu rhoncus ac, egestas congue risus.',
                  nodeStyles: {
                    textAlign: 'left'
                  },
                  styles: {
                    font: [
                      {
                        variation: 'Liberation Serif:i4',
                        size: '14',
                        offsets: [{start: 0, end: 317}]
                      }
                    ]
                  }
                }
              },
              {
                nodeType: 'list-item',
                content: {
                  text: '17. First list item.',
                  nodeStyles: {
                    textAlign: 'left'
                  },
                  styles: {
                    font: [
                      {
                        variation: 'DejaVu Sans:n4',
                        size: '14',
                        offsets: [{start: 0, end: 20}]
                      }
                    ]
                  }
                }
              },
              {
                nodeType: 'list-item',
                content: {
                  text: '18. Second list item.',
                  nodeStyles: {
                    textAlign: 'left'
                  },
                  styles: {
                    font: [
                      {
                        variation: 'DejaVu Sans:n4',
                        size: '14',
                        offsets: [{start: 0, end: 21}]
                      }
                    ]
                  }
                }
              },
              {
                nodeType: 'list-item',
                content: {
                  text: '19. Third list item.',
                  nodeStyles: {
                    textAlign: 'left'
                  },
                  styles: {
                    font: [
                      {
                        variation: 'DejaVu Sans:n4',
                        size: '14',
                        offsets: [{start: 0, end: 20}]
                      }
                    ]
                  }
                }
              }
            ]
          },
          {
            nodeType: 'list-item',
            content: {
              text: '20. First list item.',
              nodeStyles: {
                textAlign: 'left'
              },
              styles: {
                font: [
                  {
                    variation: 'DejaVu Sans:n4',
                    size: '14',
                    offsets: [{start: 0, end: 20}]
                  }
                ]
              }
            }
          },
          {
            nodeType: 'list-item',
            content: {
              text: '21. Second list item.',
              nodeStyles: {
                textAlign: 'left'
              },
              styles: {
                font: [
                  {
                    variation: 'DejaVu Sans:n4',
                    size: '14',
                    offsets: [{start: 0, end: 21}]
                  }
                ]
              }
            }
          },
          {
            nodeType: 'list-item',
            content: {
              text: '22. Third list item.',
              nodeStyles: {
                textAlign: 'left'
              },
              styles: {
                font: [
                  {
                    variation: 'DejaVu Sans:n4',
                    size: '14',
                    offsets: [{start: 0, end: 20}]
                  }
                ]
              }
            }
          }
        ]
      },
      {
        nodeType: 'list-item',
        content: {
          text: '23. Second list item.',
          nodeStyles: {
            textAlign: 'left'
          },
          styles: {
            font: [
              {
                variation: 'DejaVu Sans:n4',
                size: '14',
                offsets: [{start: 0, end: 21}]
              }
            ]
          }
        }
      },
      {
        nodeType: 'list-item',
        content: {
          text: '24. Third list item.',
          nodeStyles: {
            textAlign: 'left'
          },
          styles: {
            font: [
              {
                variation: 'DejaVu Sans:n4',
                size: '14',
                offsets: [{start: 0, end: 20}]
              }
            ]
          }
        }
      }
    ]
  } satisfies BranchNodeModel);
}
