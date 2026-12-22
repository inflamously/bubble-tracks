// Search the trip checklist and mark tasks complete.
const tasks = [
  { title: 'Pack lunch', completed: false },
  { title: 'Pack charger', completed: true },
  { title: 'Book train', completed: true },
];
const search = document.querySelector('#search');
const list = document.querySelector('#tasks');
const empty = document.querySelector('#empty');

function renderTasks() {
  const query = search.value.trim().toLowerCase();
  const matches = tasks.filter(task => task.title.toLowerCase().includes(query));
  list.replaceChildren();
  empty.hidden = matches.length > 0;
  for (const task of matches) {
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = task.completed;
    checkbox.addEventListener('change', () => {
      task.completed = checkbox.checked;
    });
    const label = document.createElement('label');
    label.append(checkbox, ' ' + task.title);
    const item = document.createElement('li');
    item.append(label);
    list.append(item);
  }
}

search.addEventListener('input', renderTasks);
renderTasks();
